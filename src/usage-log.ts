/*
 * 이용 결과 «넓게·자세히» 기록 — 공개 앱(app=main). 서버 = Supabase RPC solver_usage_log
 * (정본 handoff-to-main-site/supabase_solver_usage_log.sql · 사건 이름·data 칸 = 회신_MB-661 설계 표).
 * usage-analytics.ts만 이 파일을 부른다 → 계측을 싣지 않는 빌드(usage-analytics-off.ts로 바뀜)에는 이 코드가 안 담긴다.
 *
 * 한 탭 = 세션 하나(sessionStorage) · 사건은 메모리에 모았다가 10초마다 · 50줄이 차면 · 탭이 가려질 때 묶어 보낸다.
 * 레인지 원문은 sha256 지문과 함께 p_ranges로 세션당 1번(서버가 받았다고 돌려준 지문만 «보냄»으로 기억한다).
 * 회원 ID·시각·나라·IP는 서버가 채운다. 오류 문장 원문은 보내지 않는다(종류만).
 * 수집 실패가 앱을 막으면 안 되므로 전부 try로 감싼다. 워커 안에서는 부르지 않는다.
 */
import { i18n } from "./i18n";
import { deviceId, enabled, forgetUsageToken, fromTag, usageUserToken } from "./usage-db";

declare const __SUPABASE_URL__: string;
declare const __SUPABASE_ANON_KEY__: string;

export type LogKind = "calc" | "trainer" | "review" | "flow";
export type LogRow = {
  seq: number;
  t: number;
  kind: LogKind;
  name: string;
  board?: string;
  spot?: string;
  data: Record<string, unknown>;
};

// /study/ 앱(같은 주소 · 같은 탭)과 세션을 나눈다 — 서버 세션 행의 app 칸이 하나뿐이라서
const SESSION_KEY = "usage.log.session.main"; // {id, start, seq, info}
const RANGES_SENT_KEY = "usage.log.ranges.main"; // 서버가 받았다고 답한 레인지 지문(이 탭 세션)
const NAME = /^[a-z0-9_]{1,40}$/;
const SPOT = /^[A-Za-z0-9_:.|+-]{1,200}$/;
const BOARD = /^[2-9TJQKA]{3}:[a-c]{3}$/;
const HASH = /^[0-9a-f]{64}$/;
const FLUSH_MS = 10_000;
const BATCH_ROWS = 50;
const BATCH_BYTES = 48_000; // «떠나는 중» 전송 한도 64KB 안(레인지 원문 몫을 뺀다)
const ROW_BYTES = 8_000; // 서버 한도 8KB(8192) — 여유를 둔다
const ROW_BYTES_CALC_START = 16_000; // 서버 한도 16KB(16384) — calc_start만
const RANGE_BYTES = 4_096; // 서버가 받는 원문 한도
const RANGES_PER_POST = 6; // 서버는 한 번에 20개까지 본다
const RANGES_POST_BYTES = 12_000;
const RANGE_TRIES = 3; // 서버가 받았다고 답하지 않으면(하루 상한 등) 이만큼만 다시 보낸다
const QUEUE_CAP = 300; // 보내지 못하고 쌓이는 줄 상한(오프라인 등)
const T_MAX = 999_999_999;

type SessionState = { id: string; start: number; seq: number; info: boolean };

/* ── 카드·키 ── */
const RANKS = "23456789TJQKA";
const SUITS = "cdhs";
export const cardCode = (c: number) => RANKS[c >> 2] + SUITS[c & 3];
export const cardsCode = (cards: readonly number[]) => cards.map(cardCode).join("");
/** 손패 짝(엔진 꼴: 낮은 카드 | 높은 카드 << 8) → «AhKd» */
export const pairCode = (pair: number) => cardCode(pair >>> 8) + cardCode(pair & 0xff);

/**
 * 플랍 정규 키 — 숫자 세 개 높은 순 + «:» + 무늬 모양(처음 나온 무늬부터 a·b·c).
 * 같은 숫자가 있으면 무늬 모양이 사전순으로 가장 앞서는 배치. 플랍이 아니면 undefined.
 */
export const boardKey = (cards: readonly number[]): string | undefined => {
  if (cards.length < 3) return undefined;
  const flop = cards.slice(0, 3);
  if (flop.some((c) => !Number.isInteger(c) || c < 0 || c > 51) || new Set(flop).size !== 3) return undefined;
  const orders = [
    [0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0],
  ].map((o) => o.map((i) => flop[i]));
  let best: string | undefined;
  for (const order of orders) {
    if (!(order[0] >> 2 >= order[1] >> 2 && order[1] >> 2 >= order[2] >> 2)) continue;
    const seen: number[] = [];
    const shape = order
      .map((c) => {
        const s = c & 3;
        if (!seen.includes(s)) seen.push(s);
        return "abc"[seen.indexOf(s)];
      })
      .join("");
    const key = `${order.map((c) => RANKS[c >> 2]).join("")}:${shape}`;
    if (best === undefined || key < best) best = key;
  }
  return best && BOARD.test(best) ? best : undefined;
};

/* ── sha256(UTF-8) — 서버가 같은 식으로 다시 계산해 맞을 때만 원문을 저장한다 · 동기 계산(crypto.subtle은 비동기라 줄 순서가 꼬인다) ── */
const K256 = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);
export const sha256Hex = (text: string) => {
  const bytes = new TextEncoder().encode(text);
  const bitLength = bytes.length * 8;
  const total = Math.ceil((bytes.length + 9) / 64) * 64;
  const buffer = new Uint8Array(total);
  buffer.set(bytes);
  buffer[bytes.length] = 0x80;
  const view = new DataView(buffer.buffer);
  view.setUint32(total - 8, Math.floor(bitLength / 0x100000000));
  view.setUint32(total - 4, bitLength >>> 0);
  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let offset = 0; offset < total; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + s1 + ch + K256[i] + w[i]) >>> 0;
      const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (s0 + maj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
  }
  return Array.from(h, (x) => x.toString(16).padStart(8, "0")).join("");
};

/* ── 세션 ── */
const newId = () => {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};
let memorySession: SessionState | null = null;
const readSession = (): SessionState => {
  try {
    const d = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? "null");
    if (d && typeof d.id === "string" && /^[0-9a-f-]{36}$/.test(d.id) && Number.isFinite(d.start) && Number.isInteger(d.seq))
      return { id: d.id, start: d.start, seq: d.seq, info: d.info === true };
  } catch {
    // 저장소를 못 쓰면 이 페이지 메모리로만
  }
  if (!memorySession) memorySession = { id: newId(), start: Date.now(), seq: 0, info: false };
  return memorySession;
};
const writeSession = (state: SessionState) => {
  memorySession = state;
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(state));
  } catch {
    // 메모리 기록만
  }
};

/** 이 번들 파일 이름(빌드 번호) — 모듈을 읽는 순간에만 알 수 있다 */
const buildName = (() => {
  try {
    const src = (document.currentScript as HTMLScriptElement | null)?.src ?? "";
    const name = src.split("/").pop()?.replace(/\.js(\?.*)?$/, "") ?? "";
    return /^[A-Za-z0-9._-]{1,64}$/.test(name) ? name : "";
  } catch {
    return "";
  }
})();
/**
 * 들어온 주소 — 앱이 주소를 정리하기 전에 잡아 둔다.
 * 쿼리는 내용 없는 값만 남긴다(view·lang·daily·from·utm_*). 공유 링크(spot·turn 등)·로그인 code 같은 값은 이름만 qkeys로.
 */
const KEEP_PARAMS = /^(?:view|lang|daily|from|utm_[a-z]{1,12})$/;
const entry = (() => {
  try {
    const url = new URL(location.href);
    const kept = new URLSearchParams();
    const dropped: string[] = [];
    url.searchParams.forEach((value, key) => {
      if (KEEP_PARAMS.test(key)) kept.append(key, value.slice(0, 60));
      else if (/^[A-Za-z0-9_-]{1,30}$/.test(key) && !dropped.includes(key)) dropped.push(key);
    });
    const query = kept.toString();
    return { url: `${url.origin}${url.pathname}${query ? `?${query}` : ""}`.slice(0, 1000), qkeys: dropped.slice(0, 10) };
  } catch {
    return { url: "", qkeys: [] as string[] };
  }
})();

const clip = (text: unknown, max: number) => (typeof text === "string" ? text.slice(0, max) : undefined);
const sessionInfo = () => {
  const nav = navigator as Navigator & { deviceMemory?: number; standalone?: boolean };
  const info: Record<string, unknown> = {};
  const put = (key: string, make: () => unknown) => {
    try {
      const value = make();
      if (value !== undefined && value !== null && value !== "") info[key] = value;
    } catch {
      // 하나가 던져도 나머지는 적는다
    }
  };
  put("ua", () => clip(nav.userAgent, 400));
  put("screen", () => [screen.width, screen.height]);
  put("window", () => [window.innerWidth, window.innerHeight]);
  put("dpr", () => Math.round(window.devicePixelRatio * 100) / 100);
  put("langs", () => (nav.languages ?? []).slice(0, 8).map((x) => String(x).slice(0, 20)));
  put("tz", () => clip(Intl.DateTimeFormat().resolvedOptions().timeZone, 60));
  put("mem", () => (typeof nav.deviceMemory === "number" ? nav.deviceMemory : undefined));
  put("cores", () => (typeof nav.hardwareConcurrency === "number" ? nav.hardwareConcurrency : undefined));
  put("threads", () => globalThis.crossOriginIsolated === true && typeof SharedArrayBuffer !== "undefined");
  put("standalone", () => window.matchMedia?.("(display-mode: standalone)").matches === true || nav.standalone === true);
  put("touch", () => nav.maxTouchPoints);
  put("url", () => entry.url);
  put("qkeys", () => (entry.qkeys.length ? entry.qkeys : undefined));
  put("ref", () => clip(document.referrer, 1000));
  put("from", () => fromTag ?? undefined);
  // 4KB 안에 들게 — 넘으면 긴 것부터 줄인다
  for (const key of ["ref", "url", "ua"]) {
    if (JSON.stringify(info).length <= 3800) break;
    if (typeof info[key] === "string") info[key] = (info[key] as string).slice(0, 200);
  }
  return info;
};

/* ── 레인지 원문 사전(p_ranges) ── */
const pendingRanges = new Map<string, string>(); // 지문 → 원문
const rangeTries = new Map<string, number>();
const sentRanges = (): Set<string> => {
  try {
    const list = JSON.parse(sessionStorage.getItem(RANGES_SENT_KEY) ?? "[]");
    return new Set(Array.isArray(list) ? list.filter((x) => typeof x === "string" && HASH.test(x)) : []);
  } catch {
    return memorySent;
  }
};
const memorySent = new Set<string>();
const markSent = (hashes: string[]) => {
  try {
    const set = sentRanges();
    for (const h of hashes) {
      set.add(h);
      memorySent.add(h);
    }
    sessionStorage.setItem(RANGES_SENT_KEY, JSON.stringify([...set].slice(-500)));
  } catch {
    // 메모리 기록만
  }
};
/**
 * 레인지 글자 → 지문. 아직 보내지 않은 원문이면 다음 전송에 싣는다.
 * stored = 서버가 원문을 받을 수 있는 크기인가(4KB 넘는 원문은 지문만 남는다).
 */
export const noteRange = (body: string): { hash: string; stored: boolean } | null => {
  try {
    if (typeof body !== "string" || body === "") return null;
    const hash = sha256Hex(body);
    const stored = new TextEncoder().encode(body).length <= RANGE_BYTES;
    if (stored && enabled() && !sentRanges().has(hash) && !memorySent.has(hash) && pendingRanges.size < 40)
      pendingRanges.set(hash, body);
    return { hash, stored };
  } catch {
    return null;
  }
};
const takeRanges = () => {
  const out: Record<string, string> = {};
  let bytes = 0;
  for (const [hash, body] of pendingRanges) {
    if (Object.keys(out).length >= RANGES_PER_POST) break;
    const size = body.length * 3 + 70;
    if (bytes && bytes + size > RANGES_POST_BYTES) break;
    bytes += size;
    out[hash] = body;
  }
  return out;
};
const settleRanges = (sent: Record<string, string>, saved: unknown) => {
  const ok = Array.isArray(saved) ? saved.filter((x): x is string => typeof x === "string" && HASH.test(x)) : [];
  markSent(ok);
  for (const hash of Object.keys(sent)) {
    if (ok.includes(hash)) {
      pendingRanges.delete(hash);
      rangeTries.delete(hash);
      continue;
    }
    const tries = (rangeTries.get(hash) ?? 0) + 1;
    if (tries >= RANGE_TRIES) {
      pendingRanges.delete(hash);
      rangeTries.delete(hash);
    } else rangeTries.set(hash, tries);
  }
};

/* ── 줄 모으기 ── */
const queue: LogRow[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let sending = false;

/** 지나치게 큰 data는 잘라 서버 한도 안에 넣는다(긴 배열부터 줄인다) — 그래도 크면 그 줄은 버린다 */
const fit = (row: LogRow): LogRow | null => {
  const limit = row.name === "calc_start" ? ROW_BYTES_CALC_START : ROW_BYTES;
  // 서버는 바이트로 잰다 — 한글 등이 섞여도 넘지 않게 UTF-8 길이로
  const size = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;
  if (size(row) <= limit) return row;
  const data = { ...row.data };
  for (const [key, value] of Object.entries(data)) {
    if (Array.isArray(value) && value.length > 8) data[key] = value.slice(0, 8);
    else if (typeof value === "string" && value.length > 300) data[key] = value.slice(0, 300);
  }
  const small = { ...row, data: { ...data, cut: true } };
  return size(small) <= limit ? small : null;
};

export const logEvent = (
  kind: LogKind,
  name: string,
  data: Record<string, unknown> = {},
  keys: { board?: string; spot?: string } = {}
) => {
  try {
    if (!enabled() || !NAME.test(name)) return;
    const state = readSession();
    state.seq = Math.min(state.seq + 1, 9_999_999);
    writeSession(state);
    const row: LogRow = {
      seq: state.seq,
      t: Math.max(0, Math.min(T_MAX, Math.round(Date.now() - state.start))),
      kind,
      name,
      data: { ...data, locale: i18n.locale },
    };
    if (keys.board && BOARD.test(keys.board)) row.board = keys.board;
    if (keys.spot && SPOT.test(keys.spot)) row.spot = keys.spot;
    const fitted = fit(row);
    if (!fitted) return;
    queue.push(fitted);
    if (queue.length > QUEUE_CAP) queue.splice(0, queue.length - QUEUE_CAP);
    if (queue.length >= BATCH_ROWS) void flushLog(false);
    else if (!timer) timer = setTimeout(() => void flushLog(false), FLUSH_MS);
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};

/*
 * 묶어 두는 줄 — 잦은 동작(노드 클릭·보기 바꾸기)은 2초 안의 것을 한 줄로, 떠날 때 한 줄(값만 바꾼 횟수)은 탭이 가려질 때까지.
 * 같은 id가 이어 오면 data를 merge로 고쳐 가며 clicks를 센다. ms = null이면 releaseHeld·탭 가림 때만 내보낸다.
 */
type Held = {
  kind: LogKind;
  name: string;
  data: Record<string, unknown>;
  keys: { board?: string; spot?: string };
  clicks: number;
  first: number;
  timer: ReturnType<typeof setTimeout> | null;
};
const held = new Map<string, Held>();
export const releaseHeld = (id?: string) => {
  try {
    for (const key of id === undefined ? [...held.keys()] : [id]) {
      const h = held.get(key);
      if (!h) continue;
      held.delete(key);
      if (h.timer) clearTimeout(h.timer);
      logEvent(h.kind, h.name, { ...h.data, clicks: h.clicks, span_ms: Math.round(performance.now() - h.first) }, h.keys);
    }
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};
export const holdEvent = (
  id: string,
  kind: LogKind,
  name: string,
  merge: (prev: Record<string, unknown> | null) => Record<string, unknown>,
  keys: { board?: string; spot?: string } = {},
  ms: number | null = 2000
) => {
  try {
    if (!enabled()) return;
    const prev = held.get(id);
    const h: Held = prev ?? { kind, name, data: {}, keys, clicks: 0, first: performance.now(), timer: null };
    h.data = merge(prev ? prev.data : null);
    h.keys = keys;
    h.clicks += 1;
    held.set(id, h);
    if (ms !== null && !h.timer) h.timer = setTimeout(() => releaseHeld(id), ms);
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};

/** 앞에서부터 50줄 · 48KB까지 한 묶음 */
const takeBatch = () => {
  const batch: LogRow[] = [];
  let bytes = 0;
  while (queue.length && batch.length < BATCH_ROWS) {
    const size = JSON.stringify(queue[0]).length + 1;
    if (batch.length && bytes + size > BATCH_BYTES) break;
    bytes += size;
    batch.push(queue.shift()!);
  }
  return batch;
};

const post = async (batch: LogRow[], quick: boolean, withInfo: boolean, ranges: Record<string, string>) => {
  const state = readSession();
  const device = deviceId();
  if (!device) return true; // 기기 ID가 없으면 보낼 수 없다 — 버린다
  const token = await usageUserToken(quick).catch(() => null);
  const response = await fetch(`${__SUPABASE_URL__}/rest/v1/rpc/solver_usage_log`, {
    method: "POST",
    keepalive: quick,
    credentials: "omit",
    headers: {
      apikey: __SUPABASE_ANON_KEY__,
      Authorization: `Bearer ${token ?? __SUPABASE_ANON_KEY__}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      p_device: device,
      p_session: state.id,
      p_app: "main",
      p_build: buildName,
      p_locale: i18n.locale.toLowerCase(),
      p_info: withInfo ? sessionInfo() : {},
      p_events: batch,
      p_ranges: ranges,
    }),
  });
  if (response.ok) {
    if (!quick && Object.keys(ranges).length) {
      const answer = await response.json().catch(() => null);
      settleRanges(ranges, (answer as { ranges?: unknown } | null)?.ranges);
    }
    return true;
  }
  if (response.status === 401) forgetUsageToken();
  return false;
};

/** quick = 탭이 가려지는 중(토큰을 새로 받지 않고 keepalive로) · 실패하면 한 번만 다시 보내고 버린다 */
export const flushLog = async (quick: boolean) => {
  try {
    if (timer) clearTimeout(timer);
    timer = null;
    if (!enabled()) return;
    if (quick) {
      // 떠나는 중 — 답을 기다릴 수 없으니 남은 묶음을 한꺼번에 내보낸다.
      // 레인지 원문은 첫 묶음에만 싣고 «보냄»으로 친다(답을 못 읽어 다시 보내면 세션당 1번이 깨진다)
      const withInfo = !readSession().info;
      let ranges = queue.length ? takeRanges() : {};
      markSent(Object.keys(ranges));
      for (const hash of Object.keys(ranges)) pendingRanges.delete(hash);
      while (queue.length) {
        void post(takeBatch(), true, withInfo, ranges).catch(() => false);
        ranges = {};
      }
      return;
    }
    if (sending) return;
    sending = true;
    try {
      while (queue.length) {
        const batch = takeBatch();
        const state = readSession();
        const withInfo = !state.info;
        const ranges = takeRanges();
        let ok = await post(batch, false, withInfo, ranges).catch(() => false);
        if (!ok) ok = await post(batch, false, withInfo, ranges).catch(() => false);
        if (ok && withInfo) writeSession({ ...readSession(), info: true });
        if (!ok) break; // 남은 줄은 다음 차례에(이번 묶음은 버린다)
      }
    } finally {
      sending = false;
    }
    if (queue.length && !timer) timer = setTimeout(() => void flushLog(false), FLUSH_MS);
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};

/** 앱을 열 때 한 번 — 탭 가림·돌아옴을 흐름 줄로 적고, 가려질 때 보낸다 */
export const setupUsageLog = () => {
  try {
    if (!enabled()) return;
    readSession();
    document.addEventListener("visibilitychange", () => {
      const hidden = document.visibilityState === "hidden";
      if (hidden) releaseHeld();
      logEvent("flow", hidden ? "hidden" : "visible");
      if (hidden) void flushLog(true);
    });
    window.addEventListener("pagehide", () => {
      releaseHeld();
      logEvent("flow", "leave");
      void flushLog(true);
    });
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};
