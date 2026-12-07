<template>
  <!--
    오류가 났을 때만 잠깐 뜨는 안내.
    목적은 «불편을 사과»가 아니라 «신고를 한 번에 끝내게 하는 것»이다.
    지금은 유저 화면에서 무슨 오류가 나는지 알 방법이 이것뿐이라, 신고 문턱을 최대한 낮춘다.
  -->
  <div
    v-if="errorState.toast"
    :class="
      'fixed z-50 bottom-0 inset-x-0 md:bottom-4 md:start-4 md:end-auto md:w-[24rem] ' +
      'border-t md:border md:rounded-lg border-orange-700/60 bg-neutral-800 shadow-2xl ' +
      'px-4 py-3 text-sm'
    "
  >
    <div class="flex items-start gap-3">
      <span class="text-orange-300 text-lg leading-none mt-0.5" aria-hidden="true">!</span>
      <div class="flex-grow min-w-0">
        <template v-if="errorState.memoryFailure">
          <div class="font-semibold text-neutral-100" data-testid="memory-failure">{{ ML.title }}</div>
          <p class="mt-1 text-neutral-400 leading-relaxed">
            {{ errorState.solverRetry ? ML.compress : ML.reduce }}
          </p>
        </template>
        <template v-else>
          <div class="font-semibold text-neutral-100">{{ L.title }}</div>
          <p class="mt-1 text-neutral-400 leading-relaxed">
            {{ L.body1 }}<b class="text-neutral-200">{{ L.bodyB1 }}</b
            >{{ L.body2 }}
          </p>
        </template>
        <div class="mt-2.5 flex gap-2 flex-wrap">
          <button
            v-if="errorState.solverRetry"
            type="button"
            class="button-base button-blue max-w-full whitespace-normal break-words px-3 py-1"
            @click="retry"
          >
            {{ errorState.memoryFailure ? ML.retryCompress : retrySingleThreadLabel }}
          </button>
          <button class="button-blue px-3 py-1" @click="copy">
            {{ copied ? L.copied : L.copyButton }}
          </button>
          <button class="button-base px-3 py-1" data-testid="error-toast-close" @click="close">
            {{ L.close }}
          </button>
        </div>
        <p v-if="copied" class="mt-1.5 text-xs text-neutral-500 leading-relaxed">
          {{ L.copiedHint }}
        </p>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
import { computed, defineComponent, ref, watch } from "vue";
import {
  errorState,
  errorReportText,
  dismissErrorToast,
  retrySolverSingleThread,
} from "../errors";
import { i18n, pick } from "../i18n";
import { MEMORY_FAILURE_LABELS } from "../solver-failure-labels";
import { logErrorToast } from "../usage-analytics";

const M = {
  ko: {
    title: "문제가 하나 기록됐습니다",
    body1: "화면이 이상하게 보였다면 알려주세요. 오류 내용은 ",
    bodyB1: "이 기기에만",
    body2: " 저장되고(이용 기록에는 오류 문장 대신 오류 종류와 화면·버튼 사용이 남습니다), 보낼지는 직접 정하시면 됩니다.",
    copied: "복사됨",
    copyButton: "오류 내용 복사",
    close: "닫기",
    copiedHint:
      "커뮤니티 문의글에 붙여넣어 주시면 고치는 데 씁니다. 보내기 전에 내용을 한 번 확인해 주세요.",
    promptCopy: "아래 내용을 복사해 주세요",
  },
  en: {
    title: "An error was logged",
    body1: "If something looked wrong, please let us know. The error details are stored ",
    bodyB1: "only on this device",
    body2: " (usage records keep the error type plus screen and button use, not the error text) — sharing them is entirely up to you.",
    copied: "Copied",
    copyButton: "Copy error details",
    close: "Close",
    copiedHint:
      "Paste it into a community post and we'll use it to fix the issue. Check the contents before you share it.",
    promptCopy: "Copy the text below",
  },
  ja: {
    title: "問題が1件記録されました",
    body1: "画面の表示がおかしかった場合はお知らせください。エラー内容は",
    bodyB1: "この端末にのみ",
    body2: "保存され（利用記録にはエラーの文面ではなく、エラーの種類と画面・ボタンの操作が残ります）、送るかどうかはご自身で決められます。",
    copied: "コピーしました",
    copyButton: "エラー内容をコピー",
    close: "閉じる",
    copiedHint:
      "コミュニティの投稿に貼り付けていただければ、修正に役立てます。共有する前に内容をご確認ください。",
    promptCopy: "以下の内容をコピーしてください",
  },
  es: {
    title: "Se registró un problema",
    body1: "Si algo se veía mal, cuéntanos. Los detalles del error se guardan ",
    bodyB1: "solo en este dispositivo",
    body2: " (los registros de uso guardan el tipo de error y el uso de pantallas y botones, no el texto del error) — compartirlos depende totalmente de ti.",
    copied: "Copiado",
    copyButton: "Copiar detalles del error",
    close: "Cerrar",
    copiedHint:
      "Pégalo en una publicación de la comunidad y lo usaremos para corregir el problema. Revisa el contenido antes de compartirlo.",
    promptCopy: "Copia el texto de abajo",
  },
  pt: {
    title: "Um erro foi registrado",
    body1: "Se algo pareceu errado, conte para a gente. Os detalhes do erro ficam salvos ",
    bodyB1: "somente neste dispositivo",
    body2: " (os registros de uso guardam o tipo de erro e o uso de telas e botões, não o texto do erro) — compartilhar ou não é decisão sua.",
    copied: "Copiado",
    copyButton: "Copiar detalhes do erro",
    close: "Fechar",
    copiedHint:
      "Cole em uma publicação da comunidade e vamos usar isso para corrigir o problema. Confira o conteúdo antes de compartilhar.",
    promptCopy: "Copie o texto abaixo",
  },
  de: {
    title: "Ein Fehler wurde protokolliert",
    body1: "Wenn etwas komisch aussah, sag uns Bescheid. Die Fehlerdetails bleiben ",
    bodyB1: "nur auf diesem Gerät",
    body2: " (im Nutzungsprotokoll stehen die Fehlerart und die Nutzung von Ansichten und Schaltflächen, nicht der Fehlertext) – ob du sie teilst, entscheidest du selbst.",
    copied: "Kopiert",
    copyButton: "Fehlerdetails kopieren",
    close: "Schließen",
    copiedHint:
      "Füge sie in einen Community-Beitrag ein, dann nutzen wir sie für die Behebung. Prüfe den Inhalt, bevor du ihn teilst.",
    promptCopy: "Kopiere den Text unten",
  },
  zh: {
    title: "已记录一条错误",
    // body1 + «굵은» bodyB1 + body2 로 이어 붙는 한 문장이다 — 앞뒤 공백·문장부호 위치 주의.
    // 중국어는 단어 사이를 띄우지 않으므로 ko와 같이 끝 공백을 두지 않는다
    body1: "如果画面看起来不对，欢迎告诉我们。错误内容",
    // ⚠ 이 문구는 앱의 «신뢰 약속»이다 — GuidePage.reviewBold·errBold와
    //   «글자까지» 같아야 한다 (검수에서 4가지로 갈려 있었다)
    bodyB1: "只保存在这台设备上",
    body2: "（使用记录里保留错误类型和页面、按钮的使用情况，不保留错误内容），要不要发送完全由你决定。",
    copied: "已复制",
    copyButton: "复制错误内容",
    close: "关闭",
    copiedHint:
      "把它贴到社区的提问帖里，我们会用它来修复问题。分享前请先检查一下内容。",
    promptCopy: "请复制下面的内容",
  },
  "zh-hant": {
    title: "已記錄一筆錯誤",
    // body1 + «굵은» bodyB1 + body2 로 이어 붙는 한 문장이다 — 앞뒤 공백·문장부호 위치 주의.
    // 중국어는 단어 사이를 띄우지 않으므로 ko와 같이 끝 공백을 두지 않는다
    body1: "如果畫面看起來不對，歡迎告訴我們。錯誤內容",
    // ⚠ 이 문구는 앱의 «신뢰 약속»이다 — GuidePage.reviewBold·errBold와
    //   «글자까지» 같아야 한다.
    //   「裝置」= 台灣 표기(대륙 「设备」)
    bodyB1: "只儲存在這台裝置上",
    body2: "（使用紀錄裡保留錯誤類型和頁面、按鈕的使用情況，不保留錯誤內容），要不要傳送完全由你決定。",
    copied: "已複製",
    copyButton: "複製錯誤內容",
    close: "關閉",
    copiedHint:
      "把它貼到社群的提問貼文裡，我們會用它來修正問題。分享前請先檢查一下內容。",
    promptCopy: "請複製下面的內容",
  },
  fr: {
    title: "Une erreur a été enregistrée",
    // body1 + «굵은» bodyB1 + body2 로 이어 붙는 한 문장이다 — 앞뒤 공백 주의
    body1: "Si quelque chose semblait anormal, dis-le-nous. Les détails de l'erreur sont stockés ",
    // ⚠ 이 문구는 앱의 «신뢰 약속»이다 — GuidePage.reviewBold·errBold와
    //   «글자까지» 같아야 한다
    bodyB1: "uniquement sur cet appareil",
    body2: " (les données d'utilisation gardent le type d'erreur et l'usage des écrans et boutons, pas le texte de l'erreur) — les partager ne dépend que de toi.",
    copied: "Copié",
    copyButton: "Copier les détails de l'erreur",
    close: "Fermer",
    copiedHint:
      "Colle-les dans un post de la communauté et on s'en servira pour corriger le problème. Vérifie le contenu avant de le partager.",
    promptCopy: "Copie le texte ci-dessous",
  },
  id: {
    title: "Ada error yang tercatat",
    // body1 + «굵은» bodyB1 + body2 로 이어 붙는 한 문장이다 — 앞뒤 공백 주의
    body1: "Jika ada yang terasa tidak beres, beri tahu kami. Detail error tersimpan ",
    // ⚠ 이 문구는 앱의 «신뢰 약속»이다 — GuidePage.reviewBold·errBold와
    //   «글자까지» 같아야 한다
    bodyB1: "hanya di perangkat ini",
    body2: " (catatan penggunaan menyimpan jenis error serta penggunaan layar dan tombol, bukan teks error) — membagikannya sepenuhnya keputusan Anda.",
    copied: "Tersalin",
    copyButton: "Salin detail error",
    close: "Tutup",
    copiedHint:
      "Tempelkan ke postingan pertanyaan di komunitas, dan kami akan memakainya untuk memperbaiki masalahnya. Periksa isinya sebelum membagikannya.",
    promptCopy: "Salin teks di bawah ini",
  },
  ms: {
    title: "Ralat telah direkodkan",
    // body1 + «굵은» bodyB1 + body2 로 이어 붙는 한 문장이다 — 앞뒤 공백 주의
    body1: "Jika ada yang kelihatan tidak kena, beritahu kami. Butiran ralat disimpan ",
    // ⚠ 이 문구는 앱의 «신뢰 약속»이다 — GuidePage.reviewBold·errBold와
    //   «글자까지» 같아야 한다
    bodyB1: "hanya pada peranti ini",
    body2: " (rekod penggunaan menyimpan jenis ralat serta penggunaan skrin dan butang, bukan teks ralat) — mahu berkongsi atau tidak, terpulang kepada anda.",
    copied: "Disalin",
    copyButton: "Salin butiran ralat",
    close: "Tutup",
    copiedHint:
      "Tampalkan dalam siaran soalan di komuniti, dan kami akan menggunakannya untuk membaiki masalah itu. Semak kandungannya sebelum berkongsi.",
    promptCopy: "Salin teks di bawah",
  },
  hi: {
    title: "त्रुटि दर्ज हुई",
    body1: "अगर कुछ ग़लत दिखाई दिया हो, तो हमें बताएँ। त्रुटि का विवरण ",
    bodyB1: "सिर्फ़ इस डिवाइस पर",
    body2: " सेव है (उपयोग रिकॉर्ड में त्रुटि का प्रकार और स्क्रीन व बटन का उपयोग रहते हैं, त्रुटि का टेक्स्ट नहीं) — इसे शेयर करना पूरी तरह आपकी इच्छा पर है।",
    copied: "कॉपी हो गया",
    copyButton: "त्रुटि का विवरण कॉपी करें",
    close: "बंद करें",
    copiedHint:
      "इसे कम्युनिटी पोस्ट में पेस्ट करें। इससे हमें समस्या समझने में मदद मिलेगी। शेयर करने से पहले कॉपी किया गया विवरण देख लें।",
    promptCopy: "नीचे दिया टेक्स्ट कॉपी करें",
  },
  tr: {
    title: "Bir hata kaydedildi",
    body1: "Bir sorun gördüysen bize bildir. Hata ayrıntıları ",
    bodyB1: "yalnızca bu cihazda",
    body2: " saklanır (kullanım kayıtlarında hata metni değil, hata türü ile ekran ve düğme kullanımı tutulur) — paylaşıp paylaşmamak tamamen sana kalmış.",
    copied: "Kopyalandı",
    copyButton: "Hata ayrıntılarını kopyala",
    close: "Kapat",
    copiedHint:
      "Bir topluluk gönderisine yapıştır, sorunu düzeltmek için kullanalım. Paylaşmadan önce içeriği kontrol et.",
    promptCopy: "Aşağıdaki metni kopyala",
  },
  vi: {
    title: "Đã ghi lại một lỗi",
    body1: "Nếu thấy có gì không ổn, hãy báo cho chúng tôi. Chi tiết lỗi được lưu ",
    bodyB1: "chỉ trên thiết bị này",
    body2: " (bản ghi sử dụng lưu loại lỗi và thao tác với màn hình, nút bấm, không lưu nội dung lỗi) — có chia sẻ hay không là hoàn toàn do bạn quyết định.",
    copied: "Đã sao chép",
    copyButton: "Sao chép chi tiết lỗi",
    close: "Đóng",
    copiedHint:
      "Dán vào một bài viết trong cộng đồng, chúng tôi sẽ dùng để sửa lỗi. Hãy xem lại nội dung trước khi chia sẻ.",
    promptCopy: "Sao chép đoạn văn bản bên dưới",
  },
  ru: {
    title: "Ошибка записана в журнал",
    body1: "Если что-то выглядело не так, сообщи нам. Подробности ошибки хранятся ",
    bodyB1: "только на этом устройстве",
    body2: " (в записях об использовании остаются тип ошибки и действия с экранами и кнопками, а не текст ошибки) — отправлять их или нет, решаешь ты.",
    copied: "Скопировано",
    copyButton: "Копировать текст ошибки",
    close: "Закрыть",
    copiedHint:
      "Вставь это в пост в сообществе — так мы быстрее исправим ошибку. Перед тем как делиться, проверь содержимое.",
    promptCopy: "Скопируй текст ниже",
  },
  ar: {
    title: "تم تسجيل خطأ",
    body1: "إذا ظهر لك شيء غير صحيح فأخبرنا. تُحفظ تفاصيل الخطأ ",
    bodyB1: "على هذا الجهاز فقط",
    body2: " (تحتفظ سجلات الاستخدام بنوع الخطأ واستخدام الشاشات والأزرار، لا بنص الخطأ) — ومشاركتها قرارك وحدك.",
    copied: "تم النسخ!",
    copyButton: "نسخ تفاصيل الخطأ",
    close: "إغلاق",
    copiedHint:
      "الصق النص في منشور في المجتمع لنستعمله في إصلاح المشكلة. راجع المحتوى قبل مشاركته.",
    promptCopy: "انسخ النص أدناه",
  },
  it: {
    title: "Errore registrato",
    body1: "Se hai notato un problema, segnalacelo. I dettagli dell’errore restano ",
    bodyB1: "solo su questo dispositivo",
    body2: " (i dati di utilizzo conservano il tipo di errore e l’uso di schermate e pulsanti, non il testo dell’errore): scegli tu se condividerli.",
    copied: "Copiato",
    copyButton: "Copia i dettagli dell’errore",
    close: "Chiudi",
    copiedHint:
      "Incolla il testo in un post della comunità: ci aiuterà a risolvere il problema. Controlla il contenuto prima di condividerlo.",
    promptCopy: "Copia il testo qui sotto",
  },
  pl: {
    title: "Zapisano błąd",
    body1: "Jeśli coś działało nieprawidłowo, daj nam znać. Szczegóły błędu są zapisane ",
    bodyB1: "tylko na tym urządzeniu",
    body2: " (rejestr użycia zawiera rodzaj błędu oraz informacje o użyciu ekranów i przycisków, bez treści błędu) — ty decydujesz, czy je udostępnić.",
    copied: "Skopiowano",
    copyButton: "Skopiuj szczegóły błędu",
    close: "Zamknij",
    copiedHint: "Wklej je do wpisu w społeczności — pomogą nam naprawić problem. Przed udostępnieniem sprawdź treść.",
    promptCopy: "Skopiuj poniższy tekst",
  },

  th: {
    title: "บันทึกข้อผิดพลาดแล้ว",
    body1: "ห⁠า⁠กพบสิ่งผิดปกติ แจ้งให้เราทราบได้ รายละเอียดข้อผิดพลาดเก็บไว้",
    bodyB1: "บนอุ⁠ป⁠ก⁠ร⁠ณ์นี้เท่านั้น",
    body2: " (บันทึกการใช้งานจะเก็บประเภทของข้อผิดพลาดและการใช้หน้าจอกับปุ่ม แต่ไม่เก็บข้อความข้อผิดพลาด) และคุณเลือกได้ว่าจะส่งให้เราหรือไม่",
    copied: "คัดลอกแล้ว",
    copyButton: "คัดลอกบันทึกข้อผิดพลาด",
    close: "ปิด",
    copiedHint:
      "วางลงในโพสต์ชุมชนเพื่อให้เรานำไปแก้ไขปัญหา ตรวจสอบเนื้อห⁠า⁠ก่อนแชร์",
    promptCopy: "คัดลอกข้อความด้านล่าง",
  },
  uk: {
    title: "Помилку записано",
    body1: "Якщо щось працює неправильно, повідом про це. Подробиці помилки зберігаються ",
    bodyB1: "лише на цьому пристрої",
    body2: " (у записах про використання лишаються тип помилки та дії з екранами й кнопками, а не текст помилки) — ти самостійно вирішуєш, чи ділитися ними.",
    copied: "Скопійовано",
    copyButton: "Копіювати журнал помилок",
    close: "Закрити",
    copiedHint:
      "Встав журнал у допис спільноти — він допоможе нам виправити помилку. Перед публікацією перевір його вміст.",
    promptCopy: "Скопіюй текст нижче",
  },
} as const;

export default defineComponent({
  setup() {
    const L = computed(() => M[i18n.locale]);
    const ML = computed(() => MEMORY_FAILURE_LABELS[i18n.locale] ?? MEMORY_FAILURE_LABELS.en);
    const retrySingleThreadLabel = computed(() =>
      // i18n.ts pick() 순서: ko, en, ja, es, pt, de, zh, zh-hant, fr, id, ms, hi, tr, vi, ru, ar, it.
      pick(
        "단일 스레드로 다시 시도",
        "Retry with a single thread",
        "シングルスレッドで再試行",
        "Reintentar con un solo hilo",
        "Tentar novamente com uma thread",
        "Mit einem Thread erneut versuchen",
        "使用单线程重试",
        "使用單執行緒重試",
        "Réessayer avec un seul thread",
        "Coba lagi dengan satu thread",
        "Cuba semula dengan satu thread",
        "एक थ्रेड से फिर कोशिश करें", "Tek thread ile tekrar dene", "Thử lại với một thread", "Повторить в одном потоке",
    "إعادة المحاولة بخيط واحد",
        "Riprova con un solo thread", "Spróbuj ponownie z jednym wątkiem"
      ,
        "ลองอีกครั้งด้วยเธรดเดียว",
        "Спробувати з одним потоком"
      )
    );
    const copied = ref(false);
    // 이용 기록 — 창이 뜬 것과 누른 버튼만(오류 문장은 안 넣는다)
    const toastKind = () => (errorState.memoryFailure ? "memory" as const : errorState.solverRetry ? "solver" as const : "app" as const);
    const logToast = (action: "shown" | "copy" | "retry" | "close") => logErrorToast(action, toastKind(), !!errorState.solverRetry);
    watch(() => errorState.toast, (shown) => { if (shown) logToast("shown"); }, { immediate: true });
    const retry = () => { logToast("retry"); return retrySolverSingleThread(); };
    const close = () => { logToast("close"); dismissErrorToast(); };

    const copy = async () => {
      logToast("copy");
      try {
        await navigator.clipboard.writeText(errorReportText());
        copied.value = true;
      } catch {
        // 클립보드가 막힌 환경 — 선택 가능한 형태로 대신 보여준다
        window.prompt(L.value.promptCopy, errorReportText());
      }
    };

    return {
      errorState,
      copied,
      copy,
      close,
      retry,
      retrySingleThreadLabel,
      L,
      ML,
    };
  },
});
</script>
