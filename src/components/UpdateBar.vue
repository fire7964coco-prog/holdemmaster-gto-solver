<template>
  <div class="update-bar" role="status" data-testid="update-bar">
    <ArrowPathIcon class="w-5 h-5 shrink-0" aria-hidden="true" />
    <span class="min-w-0 truncate">{{ L[0] }}</span>
    <button class="update-bar-go" data-testid="update-reload" @click="reload">{{ L[1] }}</button>
    <button class="px-2 py-1 leading-none" :aria-label="L[2]" @click="updateReady = false">✕</button>
  </div>
</template>

<script lang="ts">
import { computed, defineComponent } from "vue";
import { ArrowPathIcon } from "@heroicons/vue/20/solid";
import { i18n } from "../i18n";
import type { Locale } from "../i18n";
import { updateReady } from "../app-update";

/** [안내, 새로고침 버튼, 닫기] */
const M: Record<Locale, readonly [string, string, string]> = {
  ko: ["새 버전이 나왔어요", "새로고침", "닫기"],
  en: ["A new version is available", "Refresh", "Close"],
  ja: ["新しいバージョンがあります", "再読み込み", "閉じる"],
  es: ["Hay una nueva versión", "Actualizar", "Cerrar"],
  pt: ["Há uma nova versão", "Atualizar", "Fechar"],
  de: ["Neue Version verfügbar", "Neu laden", "Schließen"],
  zh: ["有新版本可用", "刷新", "关闭"],
  "zh-hant": ["有新版本可用", "重新整理", "關閉"],
  fr: ["Nouvelle version disponible", "Actualiser", "Fermer"],
  id: ["Versi baru tersedia", "Muat ulang", "Tutup"],
  ms: ["Versi baharu tersedia", "Muat semula", "Tutup"],
  hi: ["नया संस्करण उपलब्ध है", "रीफ़्रेश करें", "बंद करें"],
  tr: ["Yeni sürüm hazır", "Yenile", "Kapat"],
  vi: ["Đã có phiên bản mới", "Tải lại", "Đóng"],
  ru: ["Доступна новая версия", "Обновить", "Закрыть"],
  ar: ["يتوفر إصدار جديد", "تحديث", "إغلاق"],
  it: ["Nuova versione disponibile", "Aggiorna", "Chiudi"],
  pl: ["Dostępna jest nowa wersja", "Odśwież", "Zamknij"],
  th: ["มีเวอร์ชันใหม่แล้ว", "รีเฟรช", "ปิด"],
  uk: ["Доступна нова версія", "Оновити", "Закрити"],
};

export default defineComponent({
  components: { ArrowPathIcon },
  setup() {
    return { L: computed(() => M[i18n.locale]), updateReady, reload: () => location.reload() };
  },
});
</script>

<style scoped>
.update-bar {
  @apply flex items-center justify-center gap-2 h-11 px-3 text-sm md:text-base font-semibold bg-brand text-brand-ink;
}
.update-bar-go {
  @apply shrink-0 px-3 py-1 rounded-lg text-sm font-bold;
  background: rgb(var(--c-bg-1));
  color: rgb(var(--c-brand));
}
</style>
