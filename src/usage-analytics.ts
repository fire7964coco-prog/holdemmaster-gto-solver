/*
 * 이용 계측 (본체 MB-477 · 2026-10-31) — solver.holdemmaster.com 빌드 전용.
 * 다른 빌드는 webpack이 이 모듈을 src/usage-analytics-off.ts(빈 함수)로 바꿔 문다(build/variants.js).
 *
 * 🔴 Vercel(외부 서비스 · send·track)로는 카드·보드·레인지·핸드·스택·액션, 사용자 ID·이메일·닉네임·공유 ID·자유 입력 글자를 보내지 않는다.
 *    속성은 이벤트당 2개 · 값은 아래의 고정 값만. 슬라이더·반복 진행률·트레이너 문제별 기록처럼 잦은 동작은 보내지 않는다.
 * 우리 DB 자세한 기록(usage-log.ts · RPC solver_usage_log)에만 카드·보드·레인지·계산 설정·결과를 적는다(logRow · logUsage).
 *    이름·이메일·자유 입력 글자·오류 문장 원문·공유 id는 거기에도 넣지 않는다.
 * 호출은 메인 스레드에서만(워커 금지). 수집 실패가 앱을 막으면 안 되므로 모든 호출을 try로 감싼다.
 */
import { inject, track } from "@vercel/analytics";
import { i18n } from "./i18n";
import { countUsage, noRecord, setExitKey, setupUsageDb } from "./usage-db";
import { setupSessionReplay } from "./session-replay";
import { boardKey, cardsCode, holdEvent, logEvent, LogKind, noteRange, pairCode, releaseHeld, setupUsageLog } from "./usage-log";

export type UsageFeature =
  | "custom"
  | "hand_review"
  | "trainer"
  | "presets"
  | "preflop"
  | "equity";

// 소개·사용법은 기능이 아니라 안내라서 보내지 않는다
const FEATURE_OF_VIEW: Partial<Record<string, UsageFeature>> = {
  "oop-range": "custom",
  "ip-range": "custom",
  board: "custom",
  "tree-config": "custom",
  "run-solver": "custom",
  trainer: "trainer",
  presets: "presets",
  preflop: "preflop",
  equity: "equity",
};

const SCRIPT_PATH = "/_vercel/insights/script.js";
const VIEW_VALUE = /^[a-z-]{1,32}$/;
const REASON_VALUE = /^[a-z0-9_]{1,40}$/;

/** 쿼리는 view만 남기고 전부 지운다 — ?spot= 등 공유 값이 분석 데이터로 나가면 안 된다 */
const cleanUrl = (raw: string, entryView: string | null) => {
  const url = new URL(raw);
  const view = url.searchParams.get("view") ?? entryView;
  url.search = view && VIEW_VALUE.test(view) ? `?view=${view}` : "";
  url.hash = "";
  return url.toString();
};

/* ── 우리 DB에만 적는 «개선용» 열쇠(본체 MB-587·588) — 전부 내용 없는 고정 코드 · 숫자는 구간 이름으로만 · 조각당 32자 ── */
const PART = /^[a-z0-9_]{1,32}$/;
const viewKey = (view: string) => {
  const key = view.replace(/-/g, "_");
  return PART.test(key) ? key : "other";
};
/** 고정 식별자(카테고리·탭 이름) → 열쇠 조각. 형식에 안 맞으면 other */
const codeKey = (code: string) => {
  const key = code.toLowerCase().replace(/[^a-z0-9]+/g, "_");
  return PART.test(key) ? key : "other";
};

/** 탭 세션에 이름별로 cap번까지만(true = 이번에 세도 된다) — 저장소를 못 쓰면 이 페이지 메모리로만 막는다 */
const SESSION_COUNTS_KEY = "usage.session_counts";
const sessionCounts = new Map<string, number>();
const underSessionCap = (name: string, cap = 1) => {
  try {
    let stored: Record<string, number> = {};
    try {
      stored = JSON.parse(sessionStorage.getItem(SESSION_COUNTS_KEY) ?? "{}") ?? {};
    } catch {
      // 저장소를 못 쓰면 메모리 기록만
    }
    const used = Math.max(sessionCounts.get(name) ?? 0, Number(stored[name]) || 0);
    if (used >= cap) return false;
    sessionCounts.set(name, used + 1);
    try {
      sessionStorage.setItem(SESSION_COUNTS_KEY, JSON.stringify({ ...stored, [name]: used + 1 }));
    } catch {
      // 저장소를 못 쓰면 메모리 기록만
    }
    return true;
  } catch {
    return false;
  }
};

/** 걸린 시간 구간(앱 첫 화면 · 계산 엔진 준비) */
const loadBucket = (ms: number) => (ms < 1000 ? "lt1s" : ms < 3000 ? "1_3s" : ms < 6000 ? "3_6s" : "6splus");

/** 공유 링크로 들어온 탭인가(첫 주소 기준) — ?spot= = 직접 계산 · ?daily=1 = 오늘의 문제(트레이너) */
const SHARED_KEY = "usage.shared";
const sharedOfEntry = (() => {
  try {
    const params = new URLSearchParams(location.search);
    return params.has("spot") ? "custom" : params.get("daily") === "1" ? "trainer" : null;
  } catch {
    return null;
  }
})();
const sharedFeature = () => {
  try {
    return sessionStorage.getItem(SHARED_KEY);
  } catch {
    return null;
  }
};
/** 공유로 온 뒤 첫 계산(트레이너는 첫 답) — 그 탭 세션 1회 */
const countSharedCalc = (feature: string) => {
  if (sharedFeature() === feature && underSessionCap(`shared_calc:${feature}`)) countUsage(`shared_calc:${feature}`);
};
let lastView = "start";
// 직접 계산의 다섯 화면 — 어느 단계까지 갔는지(세션당 단계별 1회)
const STEP_VIEWS = ["oop-range", "ip-range", "board", "tree-config", "run-solver"];
const FAIL_KIND = /^(?:solve|finalize)_(memory|oob|crash|worker_lost|init_timeout|replaced|other)(?:_m\d_(?:st|mt))?$/;
/** Vercel reason(solve_memory_m3_mt · review_worker_timeout …) → fail_memory · fail_worker_timeout. 멈춤 버튼은 실패와 따로 stop */
const failKey = (reason: string) => {
  if (reason === "user_stop") return "stop";
  const kind = FAIL_KIND.exec(reason)?.[1] ?? reason.replace(/^review_/, "");
  const code = kind.replace(/[^a-z0-9_]/g, "").slice(0, 27);
  return code ? `fail_${code}` : "fail_other";
};
const DONE_KEY: Record<string, string> = {
  "<10": "done_lt10",
  "10-60": "done_10_60",
  "60-300": "done_60_300",
  "300+": "done_300plus",
};
const ERROR_CAP = 20; // 같은 오류가 되풀이돼도 탭당 이만큼만
let errorCount = 0;
/** 오류 종류만(이름) — 문장 원문은 보내지 않는다 */
const errorName = (value: unknown) => {
  const name = value instanceof Error ? value.name : typeof value;
  return /^[A-Za-z]{1,40}$/.test(name) ? name : "other";
};
const countAppError = (source: "error" | "rejection", value: unknown) => {
  if (errorCount++ >= ERROR_CAP) return;
  countUsage(`app_error:${lastView}`);
  logRow("flow", "app_error", { view: lastView, source, type: errorName(value) });
};

/*
 * ── 자세한 기록(우리 DB · usage-log.ts) ──
 * 화면은 원래 값(카드 번호 등)을 넘기고 키·카드 글자는 여기서 만든다(계측을 싣지 않는 빌드는 이 파일이 빈 모듈로 바뀐다).
 * data 안의 카드: 키가 CARD_KEYS(flop·board·turn_card·cards)면 카드 번호 배열 → «Ah7d2c» · hand_pair는 손패 짝 번호 → «AhKd».
 * 🔴 이 키 이름에는 카드만 넣는다(다른 숫자를 넣으면 카드 글자로 바뀐다). 한 단계 안쪽 객체·객체 배열도 같은 규칙.
 */
const CARD_KEYS = new Set(["flop", "board", "turn_card", "cards"]);
const isPlain = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype;
const withCards = (data: Record<string, unknown>, depth = 0): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (CARD_KEYS.has(key) && Array.isArray(value) && value.every((c) => Number.isInteger(c) && c >= 0 && c < 52))
      out[key] = cardsCode(value as number[]);
    else if (CARD_KEYS.has(key) && Number.isInteger(value) && (value as number) >= 0 && (value as number) < 52)
      out[key] = cardsCode([value as number]);
    else if (key === "hand_pair" && Number.isInteger(value)) out.hand = pairCode(value as number);
    else if (depth < 2 && isPlain(value)) out[key] = withCards(value, depth + 1);
    else if (depth < 2 && Array.isArray(value) && value.some(isPlain))
      out[key] = value.map((v) => (isPlain(v) ? withCards(v, depth + 1) : v));
    else out[key] = value;
  }
  return out;
};
/** 모든 자세한 줄에 지금 화면(screen)을 붙인다 — screen을 주면 그 값(오늘의 문제 = daily) */
const logRow = (kind: LogKind, name: string, data: Record<string, unknown>, board?: string, spot?: string, screen?: string) => {
  try {
    logEvent(kind, name, { ...withCards(data), screen: screen ?? lastView }, { board, spot });
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};
const round = (value: unknown, digits = 2) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return undefined;
  const f = 10 ** digits;
  return Math.round(n * f) / f;
};

/** 레인지 한 칸 — preset = 알려진 레인지(프리셋·자리 채우기)와 글자까지 같을 때 그 이름 · 아니면 지문(원문은 p_ranges로 세션당 1번) */
export type RangeSpec = { text: string; combos: number; preset?: string | null };
const rangeField = (spec: RangeSpec) => {
  const combos = round(spec.combos, 1);
  if (spec.preset && /^[a-z0-9_.:-]{1,60}$/.test(spec.preset)) return { preset: spec.preset, combos };
  const ref = noteRange(spec.text.trim());
  return ref ? { combos, hash: ref.hash, ...(ref.stored ? {} : { long: true }) } : { combos };
};

/** 화면이 직접 남기는 자세한 줄(다음 회차 화면들이 쓴다) — 카드는 번호로 넘긴다 */
export const logUsage = (
  kind: LogKind,
  name: string,
  data: Record<string, unknown>,
  keys: { flop?: number[] } = {}
) => {
  try {
    logRow(kind, name, data, keys.flop ? boardKey(keys.flop) : undefined);
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};

/** 앱 밖으로 나가는 링크를 누른 순간(주소 대신 호스트와 놓인 자리만) — /study/ 앱으로 가는 것도 여기서 센다 */
const onOutboundClick = (event: MouseEvent) => {
  try {
    const link = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
    if (!link) return;
    const url = new URL(link.href, location.href);
    if (!/^https?:$/.test(url.protocol)) return;
    const study = url.origin === location.origin && url.pathname.startsWith("/study");
    if (url.origin === location.origin && !study) return;
    const placement = url.searchParams.get("utm_content");
    logRow("flow", "outbound", {
      host: study ? "study" : /^[a-z0-9.-]{1,80}$/.test(url.hostname) ? url.hostname : "other",
      placement: placement && /^[a-z-]{1,40}$/.test(placement) ? placement : undefined,
    });
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};

export const setupAnalytics = () => {
  if (noRecord()) return; // 운영자 브라우저 — 화면 녹화·Vercel 통계·우리 DB 기록을 시작하지 않는다
  setupUsageDb();
  try {
    // 탭을 닫을 때 열려 있던 프리셋 미리보기의 preset_leave — usage-log의 «떠날 때 보내기»보다 먼저 줄을 넣으려고 앞에서 단다
    window.addEventListener("pagehide", () => trackPresetLeave("close"));
  } catch {
    // 수집 실패는 앱과 무관하다
  }
  setupUsageLog();
  setupSessionReplay();
  setExitKey(() => `exit:${lastView}`);
  try {
    // 스크립트 오류만 센다(메시지는 안 보낸다) — 이미지·스크립트 로딩 실패는 error 객체가 없어 빠진다
    window.addEventListener("error", (event) => event.error && countAppError("error", event.error));
    window.addEventListener("unhandledrejection", (event) => countAppError("rejection", event.reason));
    document.addEventListener("click", onOutboundClick, true);
  } catch {
    // 수집 실패는 앱과 무관하다
  }
  try {
    // App.vue가 마운트하며 주소에서 ?view=를 지우므로, 첫 페이지뷰에 쓸 값을 먼저 잡아 둔다
    let entryView = new URLSearchParams(location.search).get("view");

    // errors.ts의 로딩 실패 기록보다 먼저 받아 끊는다 — 광고 차단으로 이 스크립트만 막혀도
    // 사용자에게 오류 안내가 뜨면 안 된다. index.ts에서 setupErrorCapture보다 먼저 불러야 한다.
    window.addEventListener(
      "error",
      (event) => {
        const target = event.target as HTMLScriptElement | null;
        if (target?.tagName === "SCRIPT" && target.src.includes(SCRIPT_PATH)) {
          event.stopImmediatePropagation();
        }
      },
      true
    );

    inject({
      mode: "production",
      beforeSend: (event) => {
        try {
          const url = cleanUrl(event.url, event.type === "pageview" ? entryView : null);
          if (event.type === "pageview") entryView = null;
          return { ...event, url };
        } catch {
          return null; // 정리하지 못한 주소는 보내지 않는다
        }
      },
    });
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};

const send = (name: string, data: Record<string, string>) => {
  // 우리 DB에는 «이벤트:기능» 횟수만(usage-db.ts) — Vercel과 같은 이름이라 두 통계를 대조할 수 있다
  countUsage(name === "item_save" ? `item_save:${data.kind}` : data.feature ? `${name}:${data.feature}` : name);
  try {
    track(name, data);
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};

const OPENED_KEY = "usage.opened";
const opened = new Set<string>();

const alreadyOpened = (feature: string) => {
  if (opened.has(feature)) return true;
  opened.add(feature);
  try {
    const stored: string[] = JSON.parse(sessionStorage.getItem(OPENED_KEY) ?? "[]");
    if (stored.includes(feature)) return true;
    sessionStorage.setItem(OPENED_KEY, JSON.stringify([...stored, feature]));
  } catch {
    // 저장소를 못 쓰면 이 탭의 메모리 기록만으로 1회를 지킨다
  }
  return false;
};

/** 기능 화면에 처음 들어갈 때(세션당 기능별 1회) · 자세한 기록에는 화면을 옮길 때마다 view 한 줄 */
let viewSince = 0;
export const trackFeatureOpen = (view: string) => {
  try {
    const from = lastView;
    const to = viewKey(view);
    if (from === "equity" && to !== "equity") releaseHeld("equity_edit"); // 에퀴티 화면을 떠날 때 값 바꾼 횟수 1줄
    const now = performance.now();
    lastView = to;
    logRow("flow", "view", { to, from, stay_ms: Math.round(now - viewSince) });
    viewSince = now;
  } catch {
    // 수집 실패는 앱과 무관하다
  }
  lastView = viewKey(view);
  if (underSessionCap("entry")) countUsage(`entry:${lastView}`); // 탭 세션의 첫 화면
  if (view === "guide") trackHelpOpen("guide");
  if (STEP_VIEWS.includes(view) && !alreadyOpened(`step:${view}`)) countUsage(`step:${lastView}`);
  const feature = FEATURE_OF_VIEW[view];
  if (!feature || alreadyOpened(feature)) return;
  send("feature_open", { feature, locale: i18n.locale });
};

/** 기능 화면 안의 갈래(오늘의 문제·내 스팟) — 우리 DB에만 적는다(Vercel 이벤트 값은 그대로) · 세션당 1회 */
const subOpened = new Set<string>();
export const trackSubFeatureOpen = (feature: "daily" | "my_spots") => {
  if (subOpened.has(feature)) return;
  subOpened.add(feature);
  countUsage(`feature_open:${feature}`);
};

/* 로그인 — 누른 순간 방식을 적어 두었다가(탭 저장소 · 공개 앱 ↔ /study/ 같은 탭) 돌아와서 읽는다. 계정 내용은 보내지 않는다 */
const LOGIN_METHOD_KEY = "usage.login_method";
const LOGIN_METHODS = ["google", "kakao", "telegram"];
const loginMethod = (provider: string) => {
  const method = provider.replace(/^custom:/, "");
  return LOGIN_METHODS.includes(method) ? method : "unknown";
};
/** 로그인 버튼을 눌러 공급자 창으로 떠나는 순간(signIn) */
export const trackLoginStart = (provider: string) => {
  try {
    const method = loginMethod(provider);
    try {
      sessionStorage.setItem(LOGIN_METHOD_KEY, method);
    } catch {
      // 저장소를 못 쓰면 돌아와서 unknown으로 센다
    }
    countUsage(`login_start:${method}`);
    logRow("flow", "login_start", { method, view: lastView });
    // 로그인을 누른 그 순간의 화면(본체 MB-592 ①) — 탭 세션 1회
    if (underSessionCap("login_from")) countUsage(`login_from:${lastView}`);
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};
/** 로그인에서 돌아와 세션을 받은 순간 */
export const trackLogin = () => {
  let method = "unknown";
  try {
    const stored = sessionStorage.getItem(LOGIN_METHOD_KEY);
    sessionStorage.removeItem(LOGIN_METHOD_KEY);
    if (stored && LOGIN_METHODS.includes(stored)) method = stored;
  } catch {
    // 저장소를 못 쓰면 unknown
  }
  countUsage(`login:${method}`);
  logRow("flow", "login", { method });
};

/**
 * 트레이너 답 한 번 + 결과 등급(최선·허용·검토)을 문제 종류별로 — 문제·정답 내용은 보내지 않는다.
 * kind = 문제의 카테고리 고정 값(srp·3bp·4bp·blind) · daily · my_spots · flop_<카테고리>
 */
export const trackTrainerAnswer = (grade: "best" | "good" | "miss", kind: string) => {
  countUsage("trainer_answer");
  try {
    countUsage(`trainer_${grade}:${codeKey(kind)}`);
  } catch {
    // 수집 실패는 앱과 무관하다
  }
  countSharedCalc("trainer");
};

/** 사용자가 입력 오류 안내를 본 순간(안내가 새로 뜰 때) — 칸 = 고정 이름 · 탭 세션에 칸별 5회까지 */
export const trackInputError = (field: string) => {
  const key = `input_error:${codeKey(field)}`;
  if (underSessionCap(key, 5)) countUsage(key);
};

/** 도움말(사용법 화면 · 물음표 풀이)을 연 순간 — 탭 세션에 주제별 1회(마우스만 올려도 열려서) */
export const trackHelpOpen = (topic: string) => {
  const key = `help_open:${codeKey(topic)}`;
  if (!underSessionCap(key)) return;
  countUsage(key);
  logRow("flow", "help_open", { topic: codeKey(topic) });
};

/** 앱이 첫 화면을 그린 순간(페이지 시작부터 · 탭 세션 1회) */
export const trackAppLoad = () => {
  try {
    const ms = Math.round(performance.now());
    logRow("flow", "app_load", { ms, view: lastView });
    if (underSessionCap("load_app")) countUsage(`load_app:${loadBucket(ms)}`);
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};
/** 계산 엔진(워커+wasm)이 준비되기까지 — 탭 세션 1회 */
export const trackEngineLoad = (ms: number) => {
  try {
    if (Number.isFinite(ms)) logRow("flow", "engine_load", { ms: Math.round(ms) });
    if (Number.isFinite(ms) && underSessionCap("load_engine")) countUsage(`load_engine:${loadBucket(ms)}`);
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};

/** 계산 결과 화면의 보기 전환(누를 때마다) — tab = 코드의 보기 이름(basics·graphs·compare·chance) */
export const trackResultTab = (tab: string) => {
  try {
    countUsage(`result_tab:${codeKey(tab)}`);
    logRow("flow", "result_tab", { tab: codeKey(tab) });
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};

/**
 * 결과 화면에서 노드를 고른 순간(액션·턴/리버 카드) — 2초 안의 것은 한 줄(clicks = 고른 횟수 · 마지막 노드).
 * line = 고른 액션 줄(x 체크 · c 콜 · f 폴드 · a 올인 · b/r + 엔진 칩 금액 · «|» = 카드가 깔림) · turn_card = 깔린 턴·리버 카드(번호).
 */
export type ResultNodeRead = { line: string; street: string; depth: number; board: number[]; dealt: number[] };
export const trackResultNode = (read: () => ResultNodeRead) => {
  try {
    const r = read();
    const data = {
      line: /^[a-z0-9.|]{0,300}$/.test(r.line) ? r.line : "other",
      street: /^[a-z]{1,8}$/.test(r.street) ? r.street : "other",
      depth: r.depth,
      turn_card: r.dealt.length ? r.dealt : undefined,
      screen: lastView,
    };
    holdEvent("result_node", "flow", "result_node", () => withCards(data), { board: boardKey(r.board) });
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};
/** 결과 화면의 표시 방식(전략·EV·에퀴티 · 막대 높이 · 무늬 …)을 바꾼 순간 — 값은 코드의 고정 이름만 · 2초 묶음 */
export const trackResultView = (options: Record<string, unknown>) => {
  try {
    const data: Record<string, unknown> = { screen: lastView };
    for (const [key, value] of Object.entries(options)) {
      if (/^[a-zA-Z]{1,30}$/.test(key) && typeof value === "string" && /^[a-z0-9_-]{1,30}$/i.test(value)) data[key] = value;
    }
    holdEvent("result_view", "flow", "result_view", () => data);
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};

/** 공유 링크로 들어와 그 내용이 열린 순간 — 첫 주소가 공유 링크였을 때만 · 탭 세션 1회 */
export const trackSharedOpen = (feature: "custom" | "trainer") => {
  try {
    if (sharedOfEntry !== feature || !underSessionCap(`shared_open:${feature}`)) return;
    try {
      sessionStorage.setItem(SHARED_KEY, feature);
    } catch {
      // 저장소를 못 쓰면 shared_calc는 못 센다
    }
    countUsage(`shared_open:${feature}`);
    logRow("flow", "shared_open", { feature });
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};

/** 설치 — prompt = 브라우저 설치 창을 띄움 · accept = 설치함(창의 수락 또는 appinstalled · 한 번만) */
let installAccepted = false;
export const trackInstall = (stage: "prompt" | "accept") => {
  if (stage === "accept") {
    if (installAccepted) return;
    installAccepted = true;
  }
  countUsage(`install_${stage}`);
  logRow("flow", "install", { stage });
};

/** 사용자가 앱 안에서 언어를 바꾼 순간(도착 언어 · 하이픈은 밑줄) */
export const trackLocaleSwitch = (locale: string) => {
  try {
    countUsage(`locale_switch:${codeKey(locale)}`);
    logRow("flow", "locale_switch", { to: codeKey(locale), from: codeKey(i18n.locale) });
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};

/*
 * 직접 계산 설정 구간(⑩) — 시작 때 한 번 구간을 정해 두고 완료·실패 때 같은 값으로 적는다.
 * 하루 합계라 cfg_start_* · cfg_done_* · cfg_fail_* 세 짝으로 «어느 설정에서 실패하나»를 본다.
 * 멈춤 버튼(user_stop)과 버려진 계산(interrupted)은 실패에 넣지 않는다.
 */
export type CalcConfigRaw = {
  boardCards: number;
  effectiveStack: number;
  startingPot: number;
  memoryBytes: number;
  rangePct: number; // 두 레인지 콤보 비중 평균 %
  targetPct: number;
  singleThread: boolean;
  betSizes: number; // 베팅 사이즈 칸에 적힌 크기 개수 합
};
const GB = 1024 * 1024 * 1024;
const configBuckets = (raw: CalcConfigRaw) => {
  const out: string[] = [];
  const add = (axis: string, bucket: string | null) => {
    if (bucket) out.push(`${axis}:${bucket}`);
  };
  add("street", raw.boardCards === 3 ? "flop" : raw.boardCards === 4 ? "turn" : raw.boardCards === 5 ? "river" : null);
  const spr = raw.startingPot > 0 ? raw.effectiveStack / raw.startingPot : NaN;
  add("spr", !Number.isFinite(spr) ? null : spr < 1 ? "lt1" : spr < 3 ? "1_3" : spr < 6 ? "3_6" : spr < 13 ? "6_13" : "13plus");
  const gb = raw.memoryBytes / GB;
  add("mem", !(gb > 0) ? null : gb < 1 ? "lt1g" : gb < 2 ? "1_2g" : gb < 3 ? "2_3g" : "3gplus");
  const r = raw.rangePct;
  add("range", !Number.isFinite(r) ? null : r < 15 ? "lt15" : r < 30 ? "15_30" : r < 50 ? "30_50" : "50plus");
  const t = raw.targetPct;
  add("target", !(t > 0) ? null : t <= 0.3 + 1e-9 ? "le03" : t <= 0.5 + 1e-9 ? "le05" : t <= 1 + 1e-9 ? "le1" : "gt1");
  add("threads", raw.singleThread ? "st" : "mt");
  const s = raw.betSizes;
  add("sizes", !Number.isFinite(s) || s < 0 ? null : s <= 6 ? "le6" : s <= 12 ? "7_12" : s <= 20 ? "13_20" : "21plus");
  return out;
};
let calcConfig: string[] | null = null;
/** 직접 계산을 시작할 때(trackCalcStart("custom") 바로 앞) — read는 여기서만 부른다(실패해도 계산은 그대로) */
export const trackCalcConfigStart = (read: () => CalcConfigRaw) => {
  calcConfig = null;
  try {
    calcConfig = configBuckets(read());
    for (const key of calcConfig) countUsage(`cfg_start_${key}`);
  } catch {
    calcConfig = null;
  }
};
const closeCalcConfig = (stage: "done" | "fail" | null) => {
  const keys = calcConfig;
  calcConfig = null;
  if (!keys || !stage) return;
  for (const key of keys) countUsage(`cfg_${stage}_${key}`);
};

/** 미리 계산한 자료를 한 번 불러 봤다(계산 시작이 없는 화면의 사용량) */
export const trackLookup = (kind: "flop_study" | "turn_pack") => {
  countUsage(`lookup:${kind}`);
};

/**
 * 계산 시작 — read는 자세한 기록이 켜진 빌드에서만 부른다(계측을 싣지 않는 빌드는 부르지 않는다).
 * detail = 숫자·고정 이름·벳 크기 글자만(카드는 board 키에 번호로).
 */
export type CalcStartRead = () => { oop: RangeSpec; ip: RangeSpec; board: number[]; detail: Record<string, unknown> };
export const trackCalcStart = (feature: UsageFeature, read?: CalcStartRead) => {
  send("calc_start", { feature, locale: i18n.locale });
  countSharedCalc(feature);
  try {
    if (!read) {
      logRow("calc", "calc_start", { feature });
      return;
    }
    const r = read();
    logRow("calc", "calc_start", { feature, oop: rangeField(r.oop), ip: rangeField(r.ip), board: r.board, ...r.detail }, boardKey(r.board));
  } catch {
    // 수집 실패는 앱과 무관하다(계산은 그대로)
  }
};

const secondsBucket = (ms: number) => {
  const seconds = ms / 1000;
  if (seconds < 10) return "<10";
  if (seconds < 60) return "10-60";
  if (seconds < 300) return "60-300";
  return "300+";
};

/** 계산 끝의 숫자(자세한 기록에만) — iter 반복 수 · expl_pct 끝 오차(팟 대비 %) · early «결과 →»로 일찍 끝냄 */
export type CalcEndDetail = { iter?: number; expl_pct?: number; early?: boolean; ms?: number };
const calcEndData = (detail?: CalcEndDetail) => {
  if (!detail) return {};
  return {
    iter: Number.isInteger(detail.iter) ? detail.iter : undefined,
    expl_pct: round(detail.expl_pct, 4),
    early: detail.early === true ? true : undefined,
  };
};

export const trackCalcDone = (feature: UsageFeature, elapsedMs: number, detail?: CalcEndDetail) => {
  send("calc_done", { feature, seconds_bucket: secondsBucket(elapsedMs) });
  countUsage(`${DONE_KEY[secondsBucket(elapsedMs)]}:${feature}`);
  if (feature === "custom") closeCalcConfig("done");
  logRow("calc", "calc_done", { feature, ms: Math.round(elapsedMs), ...calcEndData(detail) });
};

/** reason = 짧은 고정 코드 — 형식에 안 맞는 값은 내용을 보내지 않고 other로 */
export const trackCalcFail = (feature: UsageFeature, reason: string, detail?: CalcEndDetail) => {
  const code = REASON_VALUE.test(reason) ? reason : "other";
  send("calc_fail", { feature, reason: code });
  countUsage(`${failKey(reason)}:${feature}`);
  if (feature === "custom") closeCalcConfig(reason === "user_stop" || reason === "interrupted" ? null : "fail");
  // 자세한 기록: 멈춤 버튼·버려진 계산은 calc_stop, 나머지는 calc_fail(사유 = 고정 코드만)
  const stop = reason === "user_stop" || reason === "interrupted";
  logRow("calc", stop ? "calc_stop" : "calc_fail", {
    feature,
    reason: code,
    ms: detail?.ms !== undefined && Number.isFinite(detail.ms) && detail.ms >= 0 ? Math.round(detail.ms) : undefined,
    ...calcEndData(detail),
  });
};

/** 직접 계산을 오차 1% 이하에서 «결과 →»로 끝냈다(MB-636) — trackCalcDone과 함께 부른다 */
export const trackEarlyResult = () => {
  countUsage("early_result:custom");
};

/** 직접 계산 화면에서 «같은 상황이 미리 계산돼 있음» 안내를 눌러 플랍 조회로 갔다(MB-636 ④) */
/** 미리 계산한 판 안내에서 «플랍 조회 →»를 눌렀다 — custom = 같은 문제 · near = 설정 일부만 다른 비슷한 판 */
export const trackPrecomputedOpen = (kind: "custom" | "near" | "preset" = "custom") => {
  countUsage(`precomputed_open:${kind}`);
  logRow("flow", "precomputed_open", { kind });
};

/** 그 안내가 화면에 떴다(탭 세션에 종류별 1회) — 뜬 수 대비 누른 수를 보려고 */
export const trackPrecomputedShown = (kind: "exact" | "near" | "preset") => {
  const key = `precomputed_shown:${kind}`;
  if (!underSessionCap(key)) return;
  countUsage(key);
  logRow("flow", "precomputed_shown", { kind });
};

/** 계산 준비가 멈춰 다시 띄웠다 — 사용자는 실패를 안 봤어도 몇 번이나 나는지 알아야 한다 */
export const trackCalcStall = (feature: UsageFeature) => {
  send("calc_stall", { feature });
  logRow("calc", "calc_stall", { feature });
};

/*
 * 에퀴티 계산기 — 지금 화면은 2인(내 핸드 vs 상대 핸드 또는 레인지) 고정이다.
 * seats[0] = 나(cards) · seats[1] = 상대(cards 또는 range) · 자리별 win·tie(%) · n = 이 탭 세션 몇 번째 계산 ·
 * changed = 직전 계산 뒤 바꾼 칸(hand·villain·range·board·mode).
 */
const EQUITY_FIELDS = ["hand", "villain", "range", "board", "mode"] as const;
export type EquityField = (typeof EQUITY_FIELDS)[number];
let equityRuns = 0;
let equityChanged = new Set<EquityField>();
export type EquityRunDetail = {
  hero: number[];
  villain: { cards: number[] } | { range: RangeSpec };
  board: number[];
  ms: number;
  result?: { win: number; tie: number; lose: number; equity: number; method: string; villainCombos: number; evaluations: number };
  fail?: string;
};
export const trackEquityRun = (detail: EquityRunDetail) => {
  try {
    equityRuns += 1;
    const changed = EQUITY_FIELDS.filter((f) => equityChanged.has(f));
    equityChanged = new Set();
    const res = detail.result;
    const villain = "cards" in detail.villain ? { cards: detail.villain.cards } : { range: rangeField(detail.villain.range) };
    logRow(
      "calc",
      "equity_run",
      {
        players: 2,
        seats: [
          { cards: detail.hero, win: round(res?.win), tie: round(res?.tie) },
          { ...villain, win: round(res?.lose), tie: round(res?.tie) },
        ],
        board: detail.board,
        equity: round(res?.equity),
        method: res && /^[a-z]{1,10}$/.test(res.method) ? res.method : undefined,
        villain_combos: res?.villainCombos,
        evaluations: res?.evaluations,
        fail: detail.fail === undefined ? undefined : /^[a-z-]{1,30}$/.test(detail.fail) ? detail.fail : "other",
        ms: Math.round(detail.ms),
        n: equityRuns,
        changed,
      },
      boardKey(detail.board)
    );
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};
/** 에퀴티 화면에서 값을 바꾼 순간 — 화면을 떠나거나 탭이 가려질 때 1줄(칸별 횟수) */
export const trackEquityEdit = (fields: EquityField[]) => {
  try {
    if (!fields.length) return;
    for (const f of fields) equityChanged.add(f);
    holdEvent(
      "equity_edit",
      "flow",
      "equity_edit",
      (prev) => {
        const counts: Record<string, unknown> = { ...(prev ?? { screen: lastView }) };
        // board는 카드 키라 횟수는 board_edits에(11-30까지의 줄은 board = 횟수)
        for (const f of fields) {
          const key = f === "board" ? "board_edits" : f;
          counts[key] = (Number(counts[key]) || 0) + 1;
        }
        return counts;
      },
      {},
      null
    );
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};

export const trackShare = (feature: UsageFeature) => {
  send("result_share", { feature, locale: i18n.locale });
};

/** 「게시판에 묻기」를 눌렀다 — 자세한 줄에는 공유 주소를 만들었는지(spot)만(주소·id는 넣지 않는다) */
export const trackBoardAsk = (feature: "custom" | "hand_review", detail?: { spot: boolean }) => {
  send("board_ask", { feature, locale: i18n.locale });
  logRow(feature === "hand_review" ? "review" : "calc", "board_ask", {
    feature,
    spot: detail ? detail.spot === true : undefined,
  });
};

/** 복기 «🔗 이 판 공유»를 눌렀다(카드·보드·주소 id는 보내지 않는다) */
export const trackHandShare = () => {
  send("hand_share", { feature: "hand_review", locale: i18n.locale });
  logRow("review", "hand_share", { feature: "hand_review" });
};

export const trackSave = (kind: "range" | "config") => {
  send("item_save", { kind, locale: i18n.locale });
};

/*
 * ── 2회차(회신_MB-661 §3 ③④⑥) — 프리셋 미리보기 · 프리플랍 차트 · 기본 트레이너·오늘의 문제 ──
 * 값은 코드의 고정 이름(프리셋 id·자리·상황·카테고리) · 숫자 · 카드 번호(카드 키에만)뿐이다.
 */
const CODE = /^[A-Za-z0-9_.:-]{1,80}$/;
const fixed = (value: unknown) => (typeof value === "string" && CODE.test(value) ? value : "other");
const msSince = (since: number) => Math.max(0, Math.round(performance.now() - since));

/* ③ 프리셋 미리보기(«결과 바로 보기») — 열 때 한 줄 · 닫을 때 한 줄(머문 ms · 바꿔 본 플레이어 수 · 어디로 갔나) */
type PresetVisit = { id: string; board: number[]; from: string; since: number; switches: number };
let presetVisit: PresetVisit | null = null;
/** from = list(목록에서 누름) · jump(트레이너 «이 스팟 결과 전체 보기» 또는 글 링크 ?preset= — 트레이너 쪽은 바로 앞 explain_open full_spot 줄로 가린다) */
export const trackPresetOpen = (id: string, board: number[], from: "list" | "jump") => {
  try {
    if (presetVisit) trackPresetLeave("other");
    presetVisit = { id: fixed(id), board: board.slice(0, 5), from, since: performance.now(), switches: 0 };
    logRow("flow", "preset_open", { preset: presetVisit.id, board: presetVisit.board, from }, boardKey(presetVisit.board));
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};
/** 미리보기에서 OOP↔IP를 바꿨다(이 화면에는 노드 이동이 없다 — 누른 것은 이것뿐) */
export const trackPresetPlayer = () => {
  if (presetVisit) presetVisit.switches += 1;
};
/** to = back(← 목록) · custom(직접 계산하기) · other(다른 화면으로) · close(탭을 닫음) */
export const trackPresetLeave = (to: "back" | "custom" | "other" | "close") => {
  try {
    const visit = presetVisit;
    presetVisit = null;
    if (!visit) return;
    logRow(
      "flow",
      "preset_leave",
      {
        preset: visit.id,
        board: visit.board,
        from: visit.from,
        stay_ms: msSince(visit.since),
        player_switches: visit.switches,
        to,
        to_custom: to === "custom",
      },
      boardKey(visit.board)
    );
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};

/* ⑥ 프리플랍 차트 — 고른 상황(mode = rfi·defend·vs3bet·vs4bet)·탭(자리 UTG… 또는 조합 bb-vs-btn…)이 바뀔 때마다 한 줄 */
let chartShown: { mode: string; tab: string; since: number } | null = null;
let chartViews = 0;
/** first = 차트 화면에 막 들어옴(앞 선택이 없다) */
export const trackChartView = (mode: string, tab: string, first = false) => {
  try {
    if (first) {
      chartShown = null;
      chartViews = 0;
    }
    const prev = chartShown;
    const now = performance.now();
    chartViews += 1;
    chartShown = { mode: fixed(mode), tab: fixed(tab), since: now };
    logRow("flow", "chart_view", {
      mode: chartShown.mode,
      tab: chartShown.tab,
      stack_bb: 100, // 지금 차트는 100bb 하나뿐
      n: chartViews,
      from_mode: prev?.mode,
      from_tab: prev?.tab,
      prev_stay_ms: prev ? Math.round(now - prev.since) : undefined,
    });
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};
/** 차트의 버튼(레인지 복사 · 솔버로 보내기) — action = 코드의 버튼 키(copy·sendOop·copy3bet …) · 2초 안에 여러 번이면 한 줄 */
export const trackChartAction = (action: string) => {
  try {
    const shown = chartShown;
    const data = { mode: shown?.mode, tab: shown?.tab, action: fixed(action), screen: lastView };
    holdEvent(`chart_action:${data.action}:${data.tab}`, "flow", "chart_action", () => data);
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};

/* ④ 기본 트레이너·오늘의 문제 — 새 앱 FlopTrainerPage의 answer 줄과 같은 꼴(screen = trainer | daily) */
export type TrainerAnswerRead = () => {
  daily: boolean;
  q: string;
  scenario: string;
  category: string;
  board: number[];
  handPair: number;
  player: string;
  path: number[];
  pot?: number;
  stack?: number;
  unit: number;
  actions: { name: string; amount: string; f: number; ev: number }[];
  pick: number;
  best: number;
  lossBb: number;
  grade: string;
  rng: { mode: string; roll: number; rolled: number; verdict: string } | null;
  freq: { mine: number[]; verdict: string; match: number; distance: number } | null;
  ms: number;
  retry: boolean;
  review: boolean;
  filter: string;
};
export const logTrainerAnswer = (read: TrainerAnswerRead) => {
  try {
    const r = read();
    const flop = r.board.slice(0, 3);
    logRow(
      "trainer",
      "answer",
      {
        q: fixed(r.q),
        scenario: fixed(r.scenario),
        category: fixed(r.category),
        flop,
        turn_card: r.board.length > 3 ? r.board.slice(3) : undefined,
        hand_pair: r.handPair,
        player: fixed(r.player),
        path: r.path.filter((x) => Number.isInteger(x)).join(".").slice(0, 200),
        pot: round(r.pot, 3),
        stack: round(r.stack, 3),
        unit: round(r.unit, 3),
        actions: r.actions.slice(0, 12).map((a) => ({
          name: fixed(a.name),
          amount: fixed(a.amount),
          f: round(a.f, 4),
          ev: round(a.ev, 3),
        })),
        pick: r.pick,
        best: r.best,
        loss_bb: round(r.lossBb, 3),
        grade: fixed(r.grade),
        rng: r.rng
          ? { mode: fixed(r.rng.mode), roll: round(r.rng.roll, 0), rolled: r.rng.rolled, verdict: fixed(r.rng.verdict) }
          : null,
        freq: r.freq
          ? {
              mine: r.freq.mine.slice(0, 12).map((v) => round(v, 1)),
              verdict: fixed(r.freq.verdict),
              match: round(r.freq.match, 1),
              distance: round(r.freq.distance, 1),
            }
          : null,
        ms: Math.max(0, Math.round(r.ms)),
        retry: r.retry === true,
        review_mode: r.review === true,
        filter: fixed(r.filter),
      },
      boardKey(flop),
      undefined,
      r.daily ? "daily" : undefined
    );
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};
/** 문제 하나에 딸린 짧은 줄(retry · explain_open)의 공통 칸 */
export type TrainerRef = { daily: boolean; q?: string; category?: string; board?: number[] };
const trainerRow = (name: string, ref: TrainerRef, extra: Record<string, unknown> = {}) => {
  try {
    const flop = ref.board?.slice(0, 3);
    logRow(
      "trainer",
      name,
      { q: ref.q === undefined ? undefined : fixed(ref.q), category: ref.category === undefined ? undefined : fixed(ref.category), flop, ...extra },
      flop ? boardKey(flop) : undefined,
      undefined,
      ref.daily ? "daily" : undefined
    );
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};
/** «같은 핸드 다시» */
export const trackTrainerRetry = (ref: TrainerRef) => trainerRow("retry", ref);
/** 채점 뒤 풀이를 더 본 순간 — what = details(모바일 «자세히 ↓») · full_spot(«이 스팟 결과 전체 보기») */
export const trackTrainerExplain = (ref: TrainerRef, what: "details" | "full_spot") => trainerRow("explain_open", ref, { what });
/** Leak Finder 칸(«이 카테고리 연습») — category = 누른 칸의 카테고리 */
export const trackTrainerLeak = (category: string, daily: boolean) =>
  trainerRow("leak_open", { daily }, { cell: fixed(category) });
/** 문제 고르기 설정을 바꿨다 — changed = 바꾼 칸 · 나머지는 바꾼 뒤의 상태 */
export const trackTrainerFilter = (state: {
  changed: "category" | "review" | "daily" | "rng" | "freq";
  category: string;
  review: boolean;
  daily: boolean;
  rng: string;
  freq: boolean;
}) => {
  try {
    logRow(
      "trainer",
      "filter",
      {
        changed: state.changed,
        category: fixed(state.category),
        review: state.review === true,
        daily: state.daily === true,
        rng: fixed(state.rng),
        freq: state.freq === true,
      },
      undefined,
      undefined,
      state.daily ? "daily" : undefined
    );
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};
/** 오늘의 문제를 처음 끝냈다(그날 첫 기록) — date = 문제 날짜(KST YYYY-MM-DD) */
export const trackDailyDone = (detail: { date: string; q: string; lossBb: number; grade: string; streak: number; signedIn: boolean }) => {
  try {
    logRow(
      "flow",
      "daily_done",
      {
        date: /^\d{4}-\d{2}-\d{2}$/.test(detail.date) ? detail.date : "other",
        q: fixed(detail.q),
        loss_bb: round(detail.lossBb, 3),
        grade: fixed(detail.grade),
        streak: Number.isInteger(detail.streak) ? detail.streak : undefined,
        signed_in: detail.signedIn === true,
      },
      undefined,
      undefined,
      "daily"
    );
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};
/** 오늘의 순위표를 펼쳤다 */
export const trackDailyBoard = (date: string, signedIn: boolean) => {
  try {
    logRow(
      "flow",
      "daily_board",
      { date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "other", signed_in: signedIn === true },
      undefined,
      undefined,
      "daily"
    );
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};

/*
 * ── 3회차(회신_MB-661 §3 ⑥ 내 스팟) — 만든 스팟 · 푼 답 · 레인지·설정 저장/불러오기 ──
 * 스팟 id(`custom:` + 설정 해시 12자)로 만들기 줄과 답 줄을 잇는다. 저장 이름·자유 입력은 넣지 않는다.
 */
const SPOT_ID = /^custom:[0-9a-f]{12}$/;
export type MySpotMade = {
  source: "result" | "review" | "study";
  id: string;
  board: number[];
  pot: number;
  stack: number;
  unitScale: number;
  locks: number;
  nodes: number;
  targetPct: number;
  achievedPct: number;
  street?: string;
  replaced: boolean;
};
/** 내 스팟을 저장했다(같은 스팟을 다시 저장하면 replaced) */
export const logMySpotMake = (made: MySpotMade) => {
  try {
    const flop = made.board.slice(0, 3);
    logRow(
      "calc",
      "myspot_make",
      {
        source: fixed(made.source),
        spot: SPOT_ID.test(made.id) ? made.id : "other",
        board: made.board,
        pot: round(made.pot, 3),
        stack: round(made.stack, 3),
        unit: round(made.unitScale, 3),
        locks: made.locks,
        nodes: made.nodes,
        target_pct: round(made.targetPct, 3),
        achieved_pct: round(made.achievedPct, 3),
        street: made.street === undefined ? undefined : fixed(made.street),
        replaced: made.replaced === true,
      },
      boardKey(flop),
      undefined,
      "my_spot"
    );
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};
export type MySpotAnswerRead = () => {
  id: string;
  board: number[];
  handPair: number;
  player: string;
  path: number[];
  pot?: number;
  stack?: number;
  unit: number;
  actions: { name: string; amount: string; f: number; ev: number }[];
  pick: number;
  best: number;
  lossBb: number;
  grade: string;
  reference: boolean;
  rng: { mode: string; roll: number; rolled: number; verdict: string } | null;
  ms: number;
  review: boolean;
};
/** 내 스팟 연습 답 — 기본 트레이너 answer 줄과 같은 꼴(screen = my_spot) */
export const logMySpotAnswer = (read: MySpotAnswerRead) => {
  try {
    const r = read();
    const flop = r.board.slice(0, 3);
    logRow(
      "trainer",
      "answer",
      {
        spot: SPOT_ID.test(r.id) ? r.id : "other",
        flop,
        turn_card: r.board.length > 3 ? r.board.slice(3) : undefined,
        hand_pair: r.handPair,
        player: fixed(r.player),
        path: r.path.filter((x) => Number.isInteger(x)).join(".").slice(0, 200),
        pot: round(r.pot, 3),
        stack: round(r.stack, 3),
        unit: round(r.unit, 3),
        actions: r.actions.slice(0, 12).map((a) => ({
          name: fixed(a.name),
          amount: fixed(a.amount),
          f: round(a.f, 4),
          ev: round(a.ev, 3),
        })),
        pick: r.pick,
        best: r.best,
        loss_bb: round(r.lossBb, 3),
        grade: fixed(r.grade),
        reference: r.reference === true,
        rng: r.rng
          ? { mode: fixed(r.rng.mode), roll: round(r.rng.roll, 0), rolled: r.rng.rolled, verdict: fixed(r.rng.verdict) }
          : null,
        ms: Math.max(0, Math.round(r.ms)),
        review_mode: r.review === true,
      },
      boardKey(flop),
      undefined,
      "my_spot"
    );
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};
/** 내 스팟을 지웠다 · 복습 모드를 켜고 껐다 */
export const logMySpotAction = (action: "delete" | "review_on" | "review_off", id: string) => {
  try {
    logRow("flow", "myspot_action", { action, spot: SPOT_ID.test(id) ? id : "other" }, undefined, undefined, "my_spot");
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};
/** 레인지·벳 설정을 저장하거나 불러왔다 — 종류·덮어쓰기·폴더 안 여부만(이름은 안 넣는다) */
export const logSavedItem = (name: "item_save" | "item_load", kind: "range" | "config", detail: { inFolder: boolean; overwrite?: boolean }) => {
  try {
    logRow("flow", name, { kind, in_folder: detail.inFolder === true, overwrite: detail.overwrite === undefined ? undefined : detail.overwrite === true });
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};
/** 오류 안내 창 — 떴다(shown) · 복사 · 다시 계산 · 닫기. kind = memory(메모리 부족) · solver(잡은 계산 오류) · app(그 밖) · 오류 문장은 안 넣는다 */
export const logErrorToast = (action: "shown" | "copy" | "retry" | "close", kind: "memory" | "solver" | "app", retry: boolean) => {
  try {
    if (action === "shown" && errorCount >= ERROR_CAP) return;
    logRow("flow", "error_toast", { action, type: kind, retry: retry === true, view: lastView });
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};
/** 사용법 «기록된 오류»에서 복사·지우기를 눌렀다 */
export const logErrorListAction = (action: "copy" | "clear", count: number) => {
  try {
    logRow("flow", "error_list", { action, n: Math.max(0, Math.min(999, Math.round(count))) });
  } catch {
    // 수집 실패는 앱과 무관하다
  }
};
