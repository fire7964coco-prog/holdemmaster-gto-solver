<template>
  <div class="result-middle flex shrink-0 border-y border-neutral-600 overflow-x-auto">
    <button
      v-for="mode in ['basics', 'graphs', 'compare'] as const"
      :key="mode"
      :class="
        'result-mode flex shrink-0 items-center justify-center font-semibold text-sm transition ' +
        (chanceMode === ''
          ? displayMode === mode
            ? 'result-mode-active bg-neutral-700 text-brand'
            : 'hover:bg-neutral-700'
          : displayMode === mode
          ? 'bg-red-950 underline'
          : 'hover:bg-red-950')
      "
      @click="updateDisplayMode(mode)"
    >
      {{ modeLabels[mode] }}
    </button>
    <button
      :class="
        'result-mode flex shrink-0 items-center justify-center font-semibold text-sm transition enabled:hover:bg-neutral-700 ' +
        (displayMode === 'chance' ? 'result-mode-active bg-neutral-700 text-brand' : '')
      "
      :disabled="chanceMode === ''"
      @click="updateDisplayMode('chance')"
    >
      {{ chanceMode ? modeLabels[chanceMode] : "" }}
    </button>

    <div
      class="result-options flex ms-auto shrink-0 items-center justify-start gap-2 snug"
    >
      <div
        v-if="['basics', 'graphs'].includes(displayMode)"
        class="flex flex-col items-start justify-center h-full"
      >
        <div class="text-sm">{{ L.player }}</div>
        <select
          v-model="displayOptions.playerBasics"
          class="w-28 px-1 py-0.5 border-neutral-600 bg-neutral-700 rounded-lg shadow cursor-pointer bg-right"
          @change="updateDisplayOptions"
        >
          <option value="auto">
            {{ L.auto(autoPlayerBasics.toUpperCase()) }}
          </option>
          <option value="oop">OOP</option>
          <option value="ip">IP</option>
        </select>
      </div>

      <div
        v-if="displayMode === 'chance'"
        class="flex flex-col items-start justify-center h-full"
      >
        <div class="text-sm">{{ L.player }}</div>
        <select
          v-model="displayOptions.playerChance"
          class="w-28 px-1 py-0.5 border-neutral-600 bg-neutral-700 rounded-lg shadow cursor-pointer bg-right"
          @change="updateDisplayOptions"
        >
          <option value="auto">
            {{ L.auto(autoPlayerChance.toUpperCase()) }}
          </option>
          <option value="oop">OOP</option>
          <option value="ip">IP</option>
        </select>
      </div>

      <div
        v-if="['basics', 'compare'].includes(displayMode)"
        class="flex flex-col items-start justify-center h-full"
      >
        <div class="text-sm">{{ L.barHeight }}</div>
        <select
          v-model="displayOptions.barHeight"
          class="w-28 px-1 py-0.5 border-neutral-600 bg-neutral-700 rounded-lg shadow cursor-pointer bg-right"
          @change="updateDisplayOptions"
        >
          <option value="normalized">{{ L.normalized }}</option>
          <option value="absolute">{{ L.absolute }}</option>
          <option value="full">{{ L.full }}</option>
        </select>
      </div>

      <div
        v-if="['basics', 'compare'].includes(displayMode)"
        class="flex flex-col items-start justify-center h-full"
      >
        <div class="text-sm">{{ L.suit }}</div>
        <select
          v-model="displayOptions.suit"
          class="w-[6.25rem] px-1 py-0.5 border-neutral-600 bg-neutral-700 rounded-lg shadow cursor-pointer bg-right"
          @change="updateDisplayOptions"
        >
          <option value="grouped">{{ L.grouped }}</option>
          <option value="individual">{{ L.individual }}</option>
        </select>
      </div>

      <div
        v-if="['basics', 'compare'].includes(displayMode)"
        class="flex flex-col items-start justify-center h-full"
      >
        <div class="text-sm">{{ L.display }}</div>
        <select
          v-model="strategyContentPair"
          class="w-[8.75rem] px-1 py-0.5 border-neutral-600 bg-neutral-700 rounded-lg shadow cursor-pointer bg-right"
          @change="updateDisplayOptions"
        >
          <option value="show,default">{{ L.strategy }}</option>
          <option value="show,eq">{{ L.strategy }} + EQ</option>
          <option value="show,ev">{{ L.strategy }} + EV</option>
          <option value="show,eqr">{{ L.strategy }} + EQR</option>
          <option value="none,default">{{ L.weight }}</option>
          <option value="none,eq">EQ</option>
          <option value="none,ev">EV</option>
          <option value="none,eqr">EQR</option>
        </select>
      </div>

      <div
        v-if="displayMode === 'graphs'"
        class="flex flex-col items-start justify-center h-full"
      >
        <div class="text-sm">{{ L.display }}</div>
        <select
          v-model="displayOptions.contentGraphs"
          class="w-20 px-1 py-0.5 border-neutral-600 bg-neutral-700 rounded-lg shadow cursor-pointer bg-right"
          @change="updateDisplayOptions"
        >
          <option value="eq">EQ</option>
          <option value="ev">EV</option>
          <option value="eqr">EQR</option>
        </select>
      </div>

      <div
        v-if="displayMode === 'chance'"
        class="flex flex-col items-start justify-center h-full"
      >
        <div class="text-sm">{{ L.chart }}</div>
        <select
          v-model="displayOptions.chartChance"
          class="w-[10.25rem] px-1 py-0.5 border-neutral-600 bg-neutral-700 rounded-lg shadow cursor-pointer bg-right"
          @change="updateDisplayOptions"
        >
          <option value="strategy-combos">{{ L.strategyCombos }}</option>
          <option value="strategy">{{ L.strategy }} (%)</option>
          <option value="eq">{{ L.equity }}</option>
          <option value="ev">EV</option>
          <option value="eqr">EQR</option>
        </select>
      </div>

      <!--
      <div class="flex items-center px-4 gap-4">
        <Tippy content="Copy range text to clipboard">
          <button
            :class="
              'flex w-8 h-8 items-center justify-center rounded-lg shadow transition-colors border ' +
              (copySuccess === 1
                ? 'border-green-600 bg-green-100'
                : copySuccess === -1
                ? 'border-red-600 bg-red-100'
                : 'border-gray-600 bg-gray-200')
            "
            @click="copyToClipboard"
            @mouseleave="onCopyTooltipLeave"
          >
            <ClipboardDocumentIcon
              v-show="copySuccess !== 1"
              :class="'w-5 h-5 ' + (copySuccess === -1 ? 'text-red-600' : '')"
            />
            <ClipboardDocumentCheckIcon
              v-show="copySuccess === 1"
              class="w-5 h-5 text-green-600"
            />
          </button>
        </Tippy>

        <Tippy content="Open solver integration menu; not yet implemented">
          <button
            class="flex w-8 h-8 items-center justify-center border border-gray-600 bg-gray-200 rounded-lg shadow transition-colors active:bg-gray-300"
          >
            <ComputerDesktopIcon class="w-5 h-5" />
          </button>
        </Tippy>
      </div>
      -->
    </div>
  </div>
</template>

<script lang="ts">
import { computed, defineComponent, reactive, ref, toRefs, watch } from "vue";
import { capitalize } from "../utils";
import * as Types from "../result-types";
import { i18n, ltrIso } from "../i18n";
import { trackResultTab, trackResultView } from "../usage-analytics";

// display-only label maps (internal mode values remain in English)
const M = {
  ko: {
    modeLabels: {
      basics: "기본",
      graphs: "그래프",
      compare: "비교",
      turn: "턴",
      river: "리버",
    } as Record<string, string>,
    player: "플레이어:",
    auto: (player: string) => `자동 (${player})`,
    barHeight: "바 높이:",
    normalized: "정규화",
    absolute: "절대값",
    full: "전체",
    suit: "수트:",
    grouped: "그룹",
    individual: "개별",
    display: "표시:",
    strategy: "전략",
    weight: "비중",
    chart: "차트:",
    strategyCombos: "전략 (콤보)",
    equity: "에퀴티",
  },
  en: {
    modeLabels: {
      basics: "Basics",
      graphs: "Graphs",
      compare: "Compare",
      turn: "Turn",
      river: "River",
    } as Record<string, string>,
    player: "Player:",
    auto: (player: string) => `Auto (${player})`,
    barHeight: "Bar Height:",
    normalized: "Normalized",
    absolute: "Absolute",
    full: "Full",
    suit: "Suit:",
    grouped: "Grouped",
    individual: "Individual",
    display: "Display:",
    strategy: "Strategy",
    weight: "Weight",
    chart: "Chart:",
    strategyCombos: "Strategy (Combos)",
    equity: "Equity",
  },
  ja: {
    modeLabels: {
      basics: "基本",
      graphs: "グラフ",
      compare: "比較",
      turn: "ターン",
      river: "リバー",
    } as Record<string, string>,
    player: "プレイヤー:",
    auto: (player: string) => `自動 (${player})`,
    barHeight: "バーの高さ:",
    normalized: "正規化",
    absolute: "絶対値",
    full: "全体",
    suit: "スート:",
    grouped: "グループ",
    individual: "個別",
    display: "表示:",
    strategy: "戦略",
    weight: "ウェイト",
    chart: "チャート:",
    strategyCombos: "戦略 (コンボ)",
    equity: "エクイティ",
  },
  es: {
    modeLabels: {
      basics: "Básicos",
      graphs: "Gráficos",
      compare: "Comparar",
      turn: "Turn",
      river: "River",
    } as Record<string, string>,
    player: "Jugador:",
    auto: (player: string) => `Auto (${player})`,
    barHeight: "Altura de barra:",
    normalized: "Normalizado",
    absolute: "Absoluto",
    full: "Completo",
    suit: "Palo:",
    grouped: "Agrupado",
    individual: "Individual",
    display: "Mostrar:",
    strategy: "Estrategia",
    weight: "Peso",
    chart: "Gráfico:",
    strategyCombos: "Estrategia (combos)",
    equity: "Equity",
  },
  pt: {
    modeLabels: {
      basics: "Básico",
      graphs: "Gráficos",
      compare: "Comparar",
      turn: "Turn",
      river: "River",
    } as Record<string, string>,
    player: "Jogador:",
    auto: (player: string) => `Auto (${player})`,
    barHeight: "Altura da barra:",
    normalized: "Normalizado",
    absolute: "Absoluto",
    full: "Completo",
    suit: "Naipe:",
    grouped: "Agrupado",
    individual: "Individual",
    display: "Mostrar:",
    strategy: "Estratégia",
    weight: "Peso",
    chart: "Gráfico:",
    strategyCombos: "Estratégia (combos)",
    equity: "Equity",
  },
  de: {
    modeLabels: {
      basics: "Basis",
      graphs: "Graphen",
      compare: "Vergleich",
      turn: "Turn",
      river: "River",
    } as Record<string, string>,
    player: "Spieler:",
    auto: (player: string) => `Auto (${player})`,
    barHeight: "Balkenhöhe:",
    normalized: "Normalisiert",
    absolute: "Absolut",
    full: "Voll",
    // suit = die Farbe (본체 브리프 §2 — gefärbt 금지)
    suit: "Farbe:",
    grouped: "Gruppiert",
    individual: "Einzeln",
    display: "Anzeige:",
    strategy: "Strategie",
    weight: "Gewicht",
    chart: "Diagramm:",
    strategyCombos: "Strategie (Combos)",
    equity: "Equity",
  },
  zh: {
    modeLabels: {
      basics: "基础",
      graphs: "图表",
      compare: "对比",
      turn: "转牌",
      river: "河牌",
    } as Record<string, string>,
    player: "玩家：",
    auto: (player: string) => `自动（${player}）`,
    barHeight: "柱高：",
    // 归一化 = 대륙 표준 표기 (대만은 正規化 — 간체판에서는 쓰지 않는다)
    normalized: "归一化",
    absolute: "绝对值",
    // 「全部」로 옮기면 아래 all(전체 핸드)과 뜻이 겹친다 — 막대가 «가득 찬다»는 뜻이므로 铺满
    full: "满格",
    // suit = 「花色」 (본체 브리프 §5 가짜친구: 「西装」 오역 주의)
    suit: "花色：",
    grouped: "分组",
    individual: "单独",
    display: "显示：",
    strategy: "策略",
    weight: "权重",
    chart: "图表：",
    strategyCombos: "策略（组合）",
    equity: "胜率",
  },
  "zh-hant": {
    modeLabels: {
      basics: "基礎",
      graphs: "圖表",
      compare: "比較",
      turn: "轉牌",
      river: "河牌",
    } as Record<string, string>,
    player: "玩家：",
    auto: (player: string) => `自動（${player}）`,
    barHeight: "長條高：",
    // ⚠ normalize는 대륙이 「归一化」, 台灣이 「正規化」다 — 간체판 주석이 그 차이를 적어 뒀다.
    //   여기서 「歸一化」로 글자만 바꾸면 대만 독자에게는 낯선 말이 된다
    normalized: "正規化",
    absolute: "絕對值",
    // 「全部」로 옮기면 아래 all(전체 핸드)과 뜻이 겹친다 — 막대가 «가득 찬다»는 뜻이므로 滿格
    full: "滿格",
    // suit = 「花色」 (가짜친구: 「西裝」 오역 주의)
    suit: "花色：",
    grouped: "合併",
    individual: "個別",
    display: "顯示：",
    strategy: "策略",
    weight: "權重",
    chart: "圖表：",
    strategyCombos: "策略（組合）",
    equity: "勝率",
  },
  fr: {
    modeLabels: {
      basics: "Bases",
      graphs: "Graphiques",
      compare: "Comparer",
      turn: "Turn",
      river: "River",
    } as Record<string, string>,
    // 콜론 앞 공백 = 프랑스 조판 관습 (짧은 라벨이라 일반 공백)
    player: "Joueur :",
    auto: (player: string) => `Auto (${player})`,
    barHeight: "Hauteur des barres :",
    normalized: "Normalisé",
    absolute: "Absolu",
    full: "Plein",
    // ⚠ 여기서 couleur는 «무늬(suit)»다 — 족보의 Couleur(플러시)와 동철이지만
    //   프랑스 카드 용어의 표준 표기라 그대로 쓴다 (브리프 ⚠ 문맥 구분 · 원어민 검수 대상)
    suit: "Couleurs (♠♥♦♣) :",
    grouped: "Groupées",
    individual: "Individuelles",
    display: "Affichage :",
    strategy: "Stratégie",
    weight: "Poids",
    chart: "Graphique :",
    strategyCombos: "Stratégie (combos)",
    equity: "Equity",
  },
  id: {
    modeLabels: {
      basics: "Dasar",
      graphs: "Grafik",
      compare: "Bandingkan",
      turn: "Turn",
      river: "River",
    } as Record<string, string>,
    player: "Pemain:",
    auto: (player: string) => `Otomatis (${player})`,
    barHeight: "Tinggi batang:",
    normalized: "Normalisasi",
    absolute: "Absolut",
    full: "Penuh",
    // 무늬 = suit (브리프 «jenis (suit)») — 족보 Flush와 겹치지 않아 그대로 쓴다
    suit: "Suit (♠♥♦♣):",
    grouped: "Digabung",
    individual: "Terpisah",
    display: "Tampilan:",
    strategy: "Strategi",
    weight: "Bobot",
    chart: "Grafik:",
    strategyCombos: "Strategi (combo)",
    equity: "Equity",
  },
  ms: {
    modeLabels: {
      basics: "Asas",
      graphs: "Graf",
      compare: "Bandingkan",
      turn: "Turn",
      river: "River",
    } as Record<string, string>,
    player: "Pemain:",
    // 「Automatik」은 탭 폭을 넘긴다 — 말레이시아 UI에서도 Auto가 통용어다
    auto: (player: string) => `Auto (${player})`,
    barHeight: "Tinggi bar:",
    // 토글 폭 제한 — 11자 이내
    normalized: "Dinormalkan",
    absolute: "Mutlak",
    full: "Penuh",
    // 무늬 = suit (리서치 §2 «jenis kad (suit)») — 족보 Flush와 겹치지 않아 그대로 쓴다
    suit: "Suit (♠♥♦♣):",
    grouped: "Digabung",
    individual: "Berasingan",
    display: "Paparan:",
    strategy: "Strategi",
    weight: "Wajaran",
    // carta = 말레이 «chart» (리서치 §3 — 사이드바 «Carta preflop»과 같은 낱말)
    chart: "Carta:",
    strategyCombos: "Strategi (combo)",
    equity: "Equity",
  },
  hi: {
    modeLabels: {
      basics: "मूल जानकारी",
      graphs: "ग्राफ़",
      compare: "तुलना",
      turn: "Turn",
      river: "River",
    } as Record<string, string>,
    player: "खिलाड़ी:",
    auto: (player: string) => `अपने आप (${player})`,
    barHeight: "बार की ऊँचाई:",
    normalized: "सामान्यीकृत",
    absolute: "मूल वज़न",
    full: "पूरा",
    suit: "Suit:",
    grouped: "समूह में",
    individual: "अलग-अलग",
    display: "दिखाएँ:",
    strategy: "रणनीति",
    weight: "वज़न",
    chart: "चार्ट:",
    strategyCombos: "रणनीति (Combos)",
    equity: "Equity",
  },
  tr: {
    modeLabels: {
      basics: "Temel",
      graphs: "Grafikler",
      compare: "Karşılaştır",
      turn: "Turn",
      river: "River",
    } as Record<string, string>,
    player: "Oyuncu:",
    auto: (player: string) => `Otomatik (${player})`,
    barHeight: "Çubuk yüksekliği:",
    normalized: "Normalize",
    absolute: "Mutlak",
    full: "Tam",
    suit: "Renk:",
    grouped: "Gruplu",
    individual: "Tek tek",
    display: "Göster:",
    strategy: "Strateji",
    weight: "Ağırlık",
    chart: "Grafik:",
    strategyCombos: "Strateji (combo)",
    equity: "Equity",
  },
  vi: {
    modeLabels: {
      basics: "Cơ bản",
      graphs: "Biểu đồ",
      compare: "So sánh",
      turn: "Turn",
      river: "River",
    } as Record<string, string>,
    player: "Người chơi:",
    auto: (player: string) => `Tự động (${player})`,
    barHeight: "Chiều cao thanh:",
    normalized: "Chuẩn hóa",
    absolute: "Tuyệt đối",
    full: "Đầy đủ",
    suit: "Chất:",
    grouped: "Gộp nhóm",
    individual: "Riêng lẻ",
    display: "Hiển thị:",
    strategy: "Chiến lược",
    weight: "Trọng số",
    chart: "Biểu đồ:",
    strategyCombos: "Chiến lược (combo)",
    equity: "Equity",
  },
  ru: {
    modeLabels: {
      basics: "Основное",
      graphs: "Графики",
      compare: "Сравнение",
      turn: "Тёрн",
      river: "Ривер",
    } as Record<string, string>,
    player: "Игрок:",
    auto: (player: string) => `Авто (${player})`,
    barHeight: "Высота полос:",
    normalized: "Нормированная",
    absolute: "Абсолютная",
    full: "Полная",
    suit: "Масть:",
    grouped: "Группами",
    individual: "По одной",
    display: "Показать:",
    strategy: "Стратегия",
    weight: "Вес",
    chart: "График:",
    strategyCombos: "Стратегия (комбо)",
    equity: "Эквити",
  },
  ar: {
    modeLabels: {
      basics: "الأساسيات",
      graphs: "الرسوم",
      compare: "مقارنة",
      turn: "التيرن",
      river: "الريفر",
    } as Record<string, string>,
    player: "اللاعب:",
    auto: (player: string) => `تلقائي (${ltrIso(player)})`,
    barHeight: "ارتفاع الأشرطة:",
    normalized: "نسبي",
    absolute: "مطلق",
    full: "كامل",
    suit: "النقش:",
    grouped: "مجمّعة",
    individual: "منفردة",
    display: "عرض:",
    strategy: "الاستراتيجية",
    weight: "الوزن",
    chart: "الرسم:",
    strategyCombos: "الاستراتيجية (تركيبات)",
    equity: "الإكويتي",
  },
  it: {
    modeLabels: { basics: "Dati", graphs: "Grafici", compare: "Confronto", turn: "Turn", river: "River" } as Record<string, string>,
    player: "Giocatore:",
    auto: (player: string) => `Auto (${player})`,
    barHeight: "Altezza barre:",
    normalized: "Normalizzato",
    absolute: "Assoluto",
    full: "Pieno",
    suit: "Semi:",
    grouped: "Raggruppati",
    individual: "Singoli",
    display: "Mostra:",
    strategy: "Strategia",
    weight: "Peso",
    chart: "Grafico:",
    strategyCombos: "Strategia (combo)",
    equity: "Equity",
  },
  pl: {
    modeLabels: {
      basics: "Podstawy",
      graphs: "Wykresy",
      compare: "Porównanie",
      turn: "Turn",
      river: "River",
    } as Record<string, string>,
    player: "Gracz:",
    auto: (player: string) => `Auto (${player})`,
    barHeight: "Wysokość słupków:",
    normalized: "Znormalizowane",
    absolute: "Bezwzględne",
    full: "Pełne wypełnienie",
    suit: "Kolor:",
    grouped: "Pogrupowane",
    individual: "Pojedyncze",
    display: "Wyświetlanie:",
    strategy: "Strategia",
    weight: "Waga",
    chart: "Wykres:",
    strategyCombos: "Strategia (Combo)",
    equity: "Equity",
  },

  th: {
    modeLabels: { basics: "ข้อมูลพื้นฐาน", graphs: "กราฟ", compare: "เปรียบเทียบ", turn: "เทิร์น", river: "ริเวอร์" } as Record<string, string>,
    player: "ผู้เล่น:",
    auto: (player: string) => `อัตโนมัติ (${player})`,
    barHeight: "ความสูงแถบ:",
    normalized: "ปรับสัดส่วน",
    absolute: "ค่าสัมบูรณ์",
    full: "เต็มความสูง",
    suit: "ดอก:",
    grouped: "รวมกลุ่ม",
    individual: "แยกค⁠อ⁠ม⁠โ⁠บ",
    display: "การแสดงผล:",
    strategy: "กลยุทธ์",
    weight: "น้ำหนัก",
    chart: "กราฟ:",
    strategyCombos: "กลยุทธ์ (ค⁠อ⁠ม⁠โ⁠บ)",
    equity: "Equity",
  },
  uk: {
    modeLabels: {basics:"Основне",graphs:"Графіки",compare:"Порівняння",turn:"Терн",river:"Рівер"} as Record<string, string>,
    player: "Гравець:",
    auto: (player: string) => `Авто (${player})`,
    barHeight: "Висота смуг:",
    normalized: "Нормалізована",
    absolute: "Абсолютна",
    full: "Повна",
    suit: "Масть:",
    grouped: "Згруповані",
    individual: "Окремі",
    display: "Показувати:",
    strategy: "Стратегія",
    weight: "Вага",
    chart: "Діаграма:",
    strategyCombos: "Стратегія (комбо)",
    equity: "Еквіті",
  },
} as const;

// import { Tippy } from "vue-tippy";
// import { ComputerDesktopIcon } from "@heroicons/vue/24/solid";
// import {
//   ClipboardDocumentIcon,
//   ClipboardDocumentCheckIcon,
// } from "@heroicons/vue/24/outline";

export default defineComponent({
  components: {
    // Tippy,
    // ComputerDesktopIcon,
    // ClipboardDocumentIcon,
    // ClipboardDocumentCheckIcon,
  },

  props: {
    displayMode: {
      type: String as () => Types.DisplayMode,
      required: true,
    },
    chanceMode: {
      type: String,
      required: true,
    },
    autoPlayerBasics: {
      type: String as () => "oop" | "ip",
      required: true,
    },
    autoPlayerChance: {
      type: String as () => "oop" | "ip",
      required: true,
    },
    copySuccess: {
      type: Number,
      required: true,
    },
  },

  emits: {
    "update:display-mode": (_displayMode: Types.DisplayMode) => true,
    "update:display-options": (_displayOptions: Types.DisplayOptions) => true,
    // "copy-to-clipboard": () => true,
    // "reset-copy-success": () => true,
  },

  setup(props, context) {
    const L = computed(() => M[i18n.locale]);
    const modeLabels = computed(() => L.value.modeLabels);
    const { chanceMode } = toRefs(props);
    let displayModeOld = "basics" as Types.DisplayMode;

    watch(chanceMode, (newValue, oldValue) => {
      if (newValue && !oldValue) {
        displayModeOld = props.displayMode;
        context.emit("update:display-mode", "chance");
      } else if (!newValue && oldValue) {
        context.emit("update:display-mode", displayModeOld);
      }
    });

    const displayOptions = reactive<Types.DisplayOptions>({
      playerBasics: "auto",
      playerChance: "auto",
      barHeight: "absolute",
      suit: "grouped",
      strategy: "show",
      contentBasics: "default",
      contentGraphs: "eq",
      chartChance: "strategy-combos",
    });

    const strategyContentPair = ref("show,default");

    const savedDisplayOptions = localStorage.getItem("display-options");

    if (savedDisplayOptions) {
      const saved = JSON.parse(savedDisplayOptions) as Types.DisplayOptions;

      // MB-648: 예전 기본값 «normalized»가 저장돼 있으면 한 번만 새 기본값(absolute)으로 —
      // 100% 핸드가 없는 레인지가 전부 꽉 찬 칸으로 보여 «100%로 바뀐다»는 신고가 왔다.
      // 저장할 때 v:2를 함께 적으므로, 그 뒤 사용자가 고른 «normalized»는 그대로 둔다.
      const legacyDefault =
        (saved as { v?: number })?.v !== 2 && saved?.barHeight === "normalized";
      if (Types.barHeightList.includes(saved?.barHeight) && !legacyDefault) {
        displayOptions.barHeight = saved.barHeight;
      }
      if (Types.suitList.includes(saved?.suit)) {
        displayOptions.suit = saved.suit;
      }
      if (Types.strategyList.includes(saved?.strategy)) {
        displayOptions.strategy = saved.strategy;
      }
      if (Types.contentBasicsList.includes(saved?.contentBasics)) {
        displayOptions.contentBasics = saved.contentBasics;
      }
      if (Types.contentGraphsList.includes(saved?.contentGraphs)) {
        displayOptions.contentGraphs = saved.contentGraphs;
      }
      if (Types.chartChanceList.includes(saved?.chartChance)) {
        displayOptions.chartChance = saved.chartChance;
      }

      strategyContentPair.value = [
        displayOptions.strategy,
        displayOptions.contentBasics,
      ].join(",");

      context.emit("update:display-options", displayOptions);
    }

    // 사용자가 보기 단추를 눌렀을 때만(자동 전환은 위 watch) — 이용 기록은 보기 이름만
    const updateDisplayMode = (displayMode: Types.DisplayMode) => {
      trackResultTab(displayMode);
      if (displayMode !== "chance") {
        displayModeOld = displayMode;
      }
      context.emit("update:display-mode", displayMode);
    };

    const updateDisplayOptions = () => {
      const options = displayOptions;
      const [strategy, content] = strategyContentPair.value.split(",");
      options.strategy = strategy as Types.DisplayOptions["strategy"];
      options.contentBasics = content as Types.DisplayOptions["contentBasics"];
      localStorage.setItem("display-options", JSON.stringify({ ...options, v: 2 }));
      trackResultView({ ...options }); // 이용 기록(우리 DB · 2초 묶음) — 고정 이름만
      context.emit("update:display-options", options);
    };

    // const copyToClipboard = () => {
    //   context.emit("copy-to-clipboard");
    // };

    // const onCopyTooltipLeave = () => {
    //   context.emit("reset-copy-success");
    // };

    return {
      capitalize,
      L,
      modeLabels,
      displayOptions,
      strategyContentPair,
      updateDisplayMode,
      updateDisplayOptions,
      // copyToClipboard,
      // onCopyTooltipLeave,
    };
  },
});
</script>
