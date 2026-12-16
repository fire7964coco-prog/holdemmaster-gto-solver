/*
 * 화면 기록(Microsoft Clarity · 2026-12-16 사장님 결정) — 사용자가 어디서 헤매는지 보려고 클릭·스크롤·화면 변화를 기록한다.
 * 이용 계측(usage-analytics.ts)이 부르므로 계측이 빠지는 빌드에는 들어가지 않는다. 운영 주소·자동화 아닌 브라우저에서만.
 * 시험 키는 이용 기록(usage.db.force)과 따로다 — 로컬 시험이 운영 DB에 줄을 넣지 않게.
 *
 * 왜 공식 붙여넣기 코드를 안 쓰나: 이 앱은 COEP require-corp라 CORP 머리가 없는 공식 태그(www.clarity.ms/tag/…)는 막힌다.
 * 그래서 같은 출처 /api/clarity(Vercel Edge 함수)가 ① 방문자 나라를 보고 ② 공식 태그에서 녹화 엔진 주소·설정만 뽑아 준다.
 * 녹화 엔진(scripts.clarity.ms)은 Access-Control-Allow-Origin: * 라서 crossOrigin="anonymous"로 실으면 COEP를 통과한다.
 * 광고 동기화 그림(c.clarity.ms/c.gif)은 싣지 않는다(COEP에 막히고 우리에게 필요 없다).
 *
 * 🔴 유럽(EEA·영국·스위스)·중국 본토·나라를 모르는 방문자는 함수가 빈 값을 돌려줘 아무것도 싣지 않는다 — 동의 창을 만들지 않기로 했기 때문.
 *    나라 목록은 함수 쪽(vercel-functions/clarity) 한 곳에만 둔다. 실패는 전부 조용히 넘긴다(앱을 막으면 안 된다).
 * 🔴 닉네임처럼 사람을 알아볼 글자는 화면에 data-clarity-mask="true"를 단다(입력칸은 Clarity가 늘 가린다).
 */
import { LIVE_HOST } from "./usage-db";

/** 출시 스위치 — 본체 개인정보처리방침에 Clarity가 실린 뒤 켠다. sessionStorage `session.replay.test`=1이면 주소·스위치와 상관없이 켠다(시험용). */
export const SESSION_REPLAY_LAUNCHED = true;

const API = "/api/clarity";
const ENGINE_HOST = "scripts.clarity.ms";
const TEST_KEY = "session.replay.test";

type ReplayConfig = { src: string; config: Record<string, unknown> & { projectId: string } };
type ClarityFn = ((...args: unknown[]) => void) & { q?: unknown[][] };

const launched = () => {
  if (SESSION_REPLAY_LAUNCHED && location.hostname === LIVE_HOST && !navigator.webdriver) return true;
  try {
    return sessionStorage.getItem(TEST_KEY) === "1";
  } catch {
    return false;
  }
};

const valid = (body: unknown): body is ReplayConfig => {
  if (!body || typeof body !== "object") return false;
  const { src, config } = body as Partial<ReplayConfig>;
  if (typeof src !== "string" || !config || typeof config !== "object") return false;
  try {
    const url = new URL(src);
    return url.protocol === "https:" && url.hostname === ENGINE_HOST && typeof config.projectId === "string";
  } catch {
    return false;
  }
};

const load = async () => {
  const response = await fetch(API, { cache: "no-store", credentials: "omit" });
  if (!response.ok) return;
  const body: unknown = await response.json();
  if (!valid(body)) return; // 빈 값 = 녹화하지 않는 지역 · 모르는 모양이면 싣지 않는다

  const w = window as unknown as { clarity?: ClarityFn };
  if (w.clarity) return; // 이미 실렸다
  const clarity: ClarityFn = (...args: unknown[]) => {
    (clarity.q = clarity.q ?? []).push(args);
  };
  w.clarity = clarity;
  clarity("start", body.config);

  const script = document.createElement("script");
  script.async = true;
  script.crossOrigin = "anonymous"; // CORS로 받아야 COEP require-corp를 통과한다
  script.src = body.src;
  document.head.appendChild(script);
};

/** usage-analytics의 setupAnalytics가 setupErrorCapture보다 먼저 부른다(엔진 로딩 실패가 오류 안내로 번지지 않게). */
export const setupSessionReplay = () => {
  try {
    if (!launched()) return;
    window.addEventListener(
      "error",
      (event) => {
        const target = event.target as HTMLScriptElement | null;
        if (target?.tagName === "SCRIPT" && target.src.includes(ENGINE_HOST)) event.stopImmediatePropagation();
      },
      true
    );
    void load().catch(() => {
      // 기록 실패는 앱과 무관하다
    });
  } catch {
    // 기록 실패는 앱과 무관하다
  }
};
