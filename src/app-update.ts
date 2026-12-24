/*
 * 새 버전 안내 (2026-12-24) — 앱을 켜 둔 채로 배포가 나가면 옛 화면이 계속 남는다. 설치 창 위쪽의 표시는 브라우저 몫이라
 * 꾸밀 수 없어서, 앱 안에 띠(UpdateBar)를 띄운다. 문서는 서비스워커가 네트워크 우선으로 주므로 새로고침이면 새 버전이 열린다.
 */
import { ref } from "vue";

const CHECK_MS = 30 * 60 * 1000;
const RECHECK_MS = 5 * 60 * 1000;

export const updateReady = ref(false);

const bundleNames = (html: string) => [...new Set(html.match(/[0-9a-f]{20}\.(?:js|css)\b/g) ?? [])].sort().join();

let lastCheck = 0;
const checkForUpdate = async (current: string) => {
  if (document.visibilityState !== "visible" || Date.now() - lastCheck < RECHECK_MS) return;
  lastCheck = Date.now();
  try {
    const res = await fetch("/", { cache: "no-store" });
    if (!res.ok) return;
    // 와이파이 로그인 화면 같은 남의 HTML에는 번들 이름이 없다 — 그때는 아무것도 하지 않는다
    const latest = bundleNames(await res.text());
    if (latest) updateReady.value = latest !== current;
  } catch {
    // 오프라인이면 다음에 다시 본다
  }
};

export const setupAppUpdate = () => {
  const own = [
    ...[...document.querySelectorAll<HTMLScriptElement>("head script[src]")].map((e) => e.getAttribute("src") ?? ""),
    ...[...document.querySelectorAll<HTMLLinkElement>('head link[rel="stylesheet"]')].map((e) => e.getAttribute("href") ?? ""),
  ];
  const current = bundleNames(own.join(" "));
  if (!current) return;
  // 방금 받은 문서이므로 첫 확인은 조금 뒤부터
  lastCheck = Date.now();
  document.addEventListener("visibilitychange", () => void checkForUpdate(current));
  window.setInterval(() => void checkForUpdate(current), CHECK_MS);
};
