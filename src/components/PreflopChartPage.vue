<template>
  <div class="preflop-page pb-6 max-w-5xl min-w-0">
    <!--
      모드별로 다른 것(탭·격자·범례·통계·안내문·버튼·설명)은 전부 script의 `modes`
      서술자에 데이터로 들어 있다. 새 모드를 추가할 때 여기에 분기를 더하지 말고
      서술자 배열에 항목을 하나 더할 것.
    -->
    <div class="flex flex-wrap gap-1.5 mb-3">
      <button
        v-for="m in modes"
        :key="m.key"
        class="preflop-mode"
        :class="modeStyle(m.key)"
        @click="mode = m.key"
      >
        {{ m.label }}
      </button>
    </div>

    <p
      class="text-sm text-neutral-400 mb-3 whitespace-normal break-words"
      data-testid="preflop-source-note"
    >{{ L.provenanceNote }}</p>

    <p class="text-sm text-ink-secondary mb-3">{{ active.intro }}</p>

    <!-- 포지션 탭(오픈) / 조합 탭(수비·vs 3벳) -->
    <div class="flex flex-wrap gap-1.5 md:gap-2 mb-4">
      <button
        v-for="tab in active.tabs"
        :key="tab.key"
        :class="
          'px-3 py-1.5 rounded-md text-sm font-semibold transition-colors ' +
          (tab.active
            ? 'bg-brand text-brand-ink'
            : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700')
        "
        @click="tab.select()"
      >
        {{ tab.label }}
        <span dir="ltr"
          :class="
            'ms-1 text-xs font-normal ' +
            (tab.active ? 'text-brand-ink/75' : 'text-neutral-500')
          "
        >
          {{ $pct($n(tab.percent)) + " " }}
        </span>
      </button>
    </div>

    <div class="flex flex-col lg:flex-row gap-4">
      <!-- 13×13 격자 -->
      <div class="shrink-0 w-full max-w-[26rem] lg:max-w-[28rem]">
        <table data-rtl-island="range-matrix" dir="ltr"
          class="w-full border-collapse select-none"
          data-testid="preflop-grid"
        >
          <tr v-for="row in 13" :key="row">
            <td
              v-for="col in 13"
              :key="col"
              class="relative border-[0.5px] border-black p-0"
              style="width: 7.69%"
            >
              <div class="pb-[100%]"></div>
              <div
                :class="
                  'absolute inset-0 ' +
                  (row === col ? 'bg-neutral-700' : 'bg-neutral-800')
                "
              >
                <template v-if="!active.dual">
                  <div
                    class="absolute inset-0 bg-bottom bg-no-repeat"
                    :style="{
                      'background-image': `linear-gradient(${yellow500} 0% 100%)`,
                      'background-size': `100% ${cellFreq(row, col)}%`,
                    }"
                  ></div>
                </template>
                <template v-else>
                  <!-- 콜(초록)을 바닥에, 레이즈(빨강)를 그 위에 쌓는다 — 전체 높이 = 계속 빈도 -->
                  <div
                    class="absolute left-0 w-full"
                    :style="{
                      bottom: '0',
                      height: cellCall(row, col) + '%',
                      background: green500,
                    }"
                  ></div>
                  <div
                    class="absolute left-0 w-full"
                    :style="{
                      bottom: cellCall(row, col) + '%',
                      height: cellRaise(row, col) + '%',
                      background: red500,
                    }"
                  ></div>
                </template>
                <span
                  :class="
                    'absolute top-0 left-0.5 z-10 text-[0.5rem] md:text-[0.6875rem] leading-tight text-shadow ' +
                    (cellActive(row, col) ? 'text-white' : 'text-neutral-500')
                  "
                >
                  {{ cellLabel(row, col) }}
                </span>
              </div>
            </td>
          </tr>
        </table>

        <!-- 범례 -->
        <div
          v-if="!active.dual"
          class="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-xs text-neutral-400"
        >
          <span class="flex items-center gap-1.5">
            <span class="inline-block w-3 h-3 rounded-sm bg-yellow-500"></span>
            {{ L.legendOpen }}
          </span>
          <span class="flex items-center gap-1.5">
            <span
              class="inline-block shrink-0 w-3 h-3 rounded-sm bg-neutral-800 border border-neutral-600 bg-bottom bg-no-repeat"
              :style="{
                'background-image': `linear-gradient(${yellow500} 0% 100%)`,
                'background-size': '100% 50%',
              }"
            ></span>
            {{ L.legendMixed }}
          </span>
          <span class="flex items-center gap-1.5">
            <span class="inline-block w-3 h-3 rounded-sm bg-neutral-800 border border-neutral-600"></span>
            {{ L.legendFold }}
          </span>
        </div>
        <div
          v-else
          class="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-xs text-neutral-400"
        >
          <span class="flex items-center gap-1.5">
            <span class="inline-block w-3 h-3 rounded-sm" :style="{ background: red500 }"></span>
            {{ active.legendRaise }}
          </span>
          <span class="flex items-center gap-1.5">
            <span class="inline-block w-3 h-3 rounded-sm" :style="{ background: green500 }"></span>
            {{ L.legendCall }}
          </span>
          <span class="flex items-center gap-1.5">
            <span class="inline-block w-3 h-3 rounded-sm bg-neutral-800 border border-neutral-600"></span>
            {{ L.legendFold }}
          </span>
          <span>{{ active.legendNote }}</span>
        </div>
      </div>

      <!-- 우측: 통계·동작·설명 -->
      <div class="flex-grow min-w-0">
        <div class="flex flex-wrap gap-2 mb-4">
          <div v-for="s in active.stats" :key="s.label" class="stat-chip">
            {{ s.label }} <b :data-testid="s.testid">{{ (isVi || isTr || isRu || isAr || isIt || isPl || isTh || isUk) && s.label === L.statCombos ? s.value : $n(s.value) }}</b>
          </div>
        </div>

        <p v-if="active.note" class="text-sm text-neutral-400 mb-4">
          {{ active.note }}
        </p>

        <div class="flex flex-wrap gap-2 mb-5">
          <button
            v-for="a in active.actions"
            :key="a.key"
            :class="a.cls"
            :disabled="a.disabled"
            @click="runAction(a)"
          >
            {{ a.label }}
          </button>
        </div>

        <div class="panel mb-4">
          <div class="section-title">{{ L.howTitle }}</div>
          <ul class="list-disc ps-5 text-sm text-neutral-300 space-y-1.5">
            <li v-for="(line, i) in active.how" :key="i">{{ line }}</li>
          </ul>
        </div>

        <div class="panel">
          <div class="section-title">{{ L.sourceTitle }}</div>
          <p class="text-sm text-neutral-400 leading-relaxed">
            {{ L.sourceBody }}
          </p>
          <p class="text-xs text-neutral-500 mt-2">
            {{ L.sourceList }}
          </p>
          <p class="text-xs text-neutral-500 mt-2">
            {{ L.phase2 }}
          </p>
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
import { computed, defineComponent, ref, watch } from "vue";
import { useStore } from "../store";
import { i18n, pctText } from "../i18n";
import { noteToolUsed } from "../pwa";
import { trackChartAction, trackChartView } from "../usage-analytics";
import {
  POSITIONS,
  Position,
  SCENARIOS,
  ScenarioId,
  VS3BET_SCENARIOS,
  Vs3BetId,
  VS4BET_SCENARIOS,
  Vs4BetId,
  gridFor,
  statsFor,
  rangeTextFor,
  defendGridsFor,
  defendStatsFor,
  defendRangeTextFor,
  vs3betGridsFor,
  vs3betStatsFor,
  vs3betReachTextFor,
  vs4betGridsFor,
  vs4betStatsFor,
  vs4betReachTextFor,
} from "../preflop-charts";
import { ranks } from "../utils";

import { C } from "../theme";

const yellow500 = C.accent;
const red500 = "#ef4444"; // 3벳 (결과 매트릭스의 벳 색과 같은 계열)
const green500 = "#22c55e"; // 콜

const M = {
  ko: {
    modeRfi: "오픈 (RFI)",
    modeDefend: "vs 오픈 (수비)",
    mode3bet: "vs 3벳 (오픈 후)",
    mode4bet: "vs 4벳 (3벳 후)",
    intro4bet:
      "내가 3벳했는데 4벳을 받았을 때의 대응 — 빨강은 5벳(올인), 초록은 콜, 나머지는 폴드입니다. 빈도는 «3벳했다면» 기준이라 3벳하지 않는 핸드는 비어 있습니다. 6맥스 캐시 100bb 기준. 4벳 크기: BB 3벳 11bb → 24bb · SB 3벳 10bb → 22bb · 뒤 포지션(CO·BTN) 3벳 7.5bb → 19bb · BB vs SB 오픈 3벳 9bb → 22bb.",
    legend5bet: "5벳 (올인)",
    legendCond4bet: "빈 칸 = 애초에 3벳 안 함",
    stat5bet: "5벳 비율",
    statContinue4bet: "계속(3벳 대비)",
    copy5bet: "5벳 레인지 복사",
    note4bet:
      "통계는 «3벳 레인지 대비» 비율입니다. 100bb에서 5벳은 사실상 올인 한 가지입니다 — 밸류는 AA·KK 중심(가끔 콜로 트랩)이고, 블러프가 섞인 BTN·SB 4벳 상대로는 QQ·AK도 5벳을 섞지만 좁은 CO·HJ·UTG 4벳 상대로는 콜합니다(UTG 4벳 상대로는 KK도 콜). 콜은 팟 오즈가 아니라 실현율이 기준입니다: 포지션이 있는 쪽(BTN·CO가 3벳한 경우)은 TT·AJs 같은 중간 핸드까지 콜을 넓히고(UTG 4벳 상대로는 JJ·TT까지), 블러프가 많은 SB 4벳을 받는 BB vs SB는 99-66·ATs·KQs·AJo-ATo까지 더 넓히며, 포지션이 없는 BB 3벳은 좁은 CO·HJ·UTG 4벳 상대로 QQ·JJ·AK 중심으로 좁힙니다(블러프가 섞인 BTN 4벳 상대로는 TT-77·AJs-ATs·AQo까지). 상대 4벳에 A5s-A4s 같은 블러프가 섞여 있어 전부 접지는 않습니다.",
    how4bet2:
      "빨강+초록이 칸을 다 채우지 못하면 그만큼 폴드입니다. 두 색이 함께면 5벳과 콜을 " +
      "혼합합니다. 3벳 레인지에 없는 핸드는 이 상황 자체가 생기지 않아 비어 있습니다.",
    intro3bet:
      "내가 오픈 레이즈했는데 3벳을 받았을 때의 대응 — 빨강은 4벳, 초록은 콜, 나머지는 폴드입니다. 빈도는 «오픈했다면» 기준이라 오픈하지 않는 핸드는 비어 있습니다. 6맥스 캐시 100bb, 오픈 2.5bb(SB 오픈은 3bb), 3벳은 BB 11bb·SB 10bb(BB vs SB 오픈은 9bb)·뒤 포지션 7.5bb 기준.",
    legend4bet: "4벳",
    legendCond: "빈 칸 = 애초에 오픈 안 함",
    stat4bet: "4벳 비율",
    statContinue: "계속(오픈 대비)",
    copy4bet: "4벳 레인지 복사",
    note3bet:
      "통계는 전체 핸드가 아니라 «오픈 레인지 대비» 비율입니다. 4벳 밸류는 QQ+/AK 중심이고(UTG 오픈은 AA·KK 중심, QQ는 콜 위주), A5s-A4s 같은 블러프를 소량 섞습니다(SB 오픈은 AJo·KQo 같은 오프수트 브로드웨이 블러프까지 더 많이). 콜은 페어·수딧 브로드웨이가 뼈대이고, 포지션이 없으면 같은 오픈 자리에서 포지션이 있을 때보다 좁게 가져갑니다. 커넥터 콜은 UTG 오픈에서는 적고(T9s 일부, BTN 3벳 상대로 98s 소량), 나머지 자리에서는 더 많이 섞입니다.",
    squeezeNote:
      "스퀴즈 = 오픈과 콜러가 모두 있는 상태에서의 3벳(여기서는 약 11~12bb). " +
      "콜러가 있으면 헤즈업 수비보다 전체 수비는 좁아지고 3벳은 밸류 중심이 " +
      "됩니다. 오버콜은 멀티웨이에서 너트를 만들 수 있는 수딧·커넥티드 핸드 위주입니다.",
    how3bet2:
      "빨강+초록이 칸을 다 채우지 못하면 그만큼 폴드입니다. 두 색이 함께면 4벳과 " +
      "콜을 혼합합니다. 오픈 레인지에 없는 핸드는 이 상황 자체가 생기지 않아 비어 있습니다.",
    intro: "포지션별 오픈 레인지(RFI) — 앞 사람이 모두 폴드했을 때 어떤 핸드로 레이즈해야 할까요? 6맥스 캐시 100bb, 오픈 2.5bb 기준입니다. 부분 채움은 공개 자료마다 오픈 여부가 갈린 경계 핸드입니다(채움 높이 = 여는 쪽 자료의 비중).",
    provenanceNote: "공개 자료 합의 + 내부 유도 차트 — 솔버 계산값이 아닙니다. 출처는 아래 «이 차트는 어떻게 만들었나요?».",
    introDefend:
      "상대가 먼저 오픈 레이즈했을 때의 대응 — 자주 나오는 조합들입니다. " +
      "빨강은 3벳, 초록은 콜, 두 색이 쌓인 높이가 수비 빈도입니다. " +
      "6맥스 캐시 100bb, 오픈 2.5bb(SB 오픈은 3bb) 기준.",
    legendOpen: "오픈 (100%)",
    legendMixed: "경계 핸드 (채움 높이 = 여는 자료 비중)",
    legendFold: "폴드",
    legend3bet: "3벳",
    legendCall: "콜",
    legendMixedDefend: "채움 높이 = 빈도 (섞인 칸은 그 비율로 혼합)",
    stat3bet: "3벳 비율",
    statCall: "콜 비율",
    statTotal: "총 수비",
    copy3bet: "3벳 레인지 복사",
    copyCall: "콜 레인지 복사",
    sbNote:
      "SB는 BTN 오픈에 사실상 «3벳 아니면 폴드»로 대응합니다 — 포지션도 없고 " +
      "BB가 아직 뒤에 남아 있어, 콜은 두 가지 불리함을 동시에 안기 때문입니다.",
    ipNote:
      "포지션이 있어도 앞 포지션의 오픈은 레인지가 강하고, 콜하면 뒤에 남은 " +
      "블라인드의 스퀴즈 위험까지 안습니다. 그래서 IP 수비는 3벳 중심의 좁은 " +
      "레인지가 되고, 콜은 페어·최상위 수딧 위주로만 남습니다.",
    statPercent: "오픈 비율",
    statCombos: "오픈 콤보",
    statHands: "오픈 핸드",
    statMixed: "경계 핸드",
    copy: "레인지 텍스트 복사",
    copied: "✓ 복사됨",
    sendOop: "① OOP 레인지로 보내기",
    sendIp: "② IP 레인지로 보내기",
    howTitle: "읽는 법",
    how1: "좌상단→우하단 대각선이 페어, 그 위(오른쪽)가 수티드, 아래(왼쪽)가 오프수트입니다.",
    how2: "부분 채움 핸드는 자료마다 오픈 여부가 갈린 경계 핸드입니다. 채움 높이는 여는 쪽 자료의 비중을 나타내며, 솔버 계산 결과가 아닙니다.",
    how3: "[레인지로 보내기]를 누르면 이 레인지가 커스텀 스팟의 레인지 입력에 채워집니다 — 플랍 이후를 직접 계산해 보세요.",
    howDefend2:
      "빨강+초록이 칸을 다 채우지 못하면 그만큼 폴드가 섞인 핸드입니다. 두 색이 함께 있는 칸은 3벳과 콜을 그 비율로 혼합합니다.",
    howDefend3:
      "[레인지 복사]로 얻은 텍스트를 커스텀 스팟의 ①/② 레인지 입력에 붙여넣으면 이 수비 레인지로 플랍 이후를 직접 계산할 수 있습니다.",
    sourceTitle: "이 차트는 어떻게 만들었나요?",
    sourceBody: "공개된 무료 GTO 자료 여러 개를 핸드 단위로 교차 검증해 «합의 레인지»를 만들고, 자료마다 판단이 갈리는 경계 핸드는 여는 쪽 자료의 비중(75/50/25%)으로 표기했습니다. BTN·SB는 이 앱의 교육 예제에 쓰이는 솔버 검증 레인지와도 대조했습니다.",
    sourceList:
      "교차 검증에 쓴 공개 자료: nlh.poker · Preflop Wizard · HoldemPro · " +
      "The Felt(about-poker.com) · BeyondGTO · ThinkGTO(BB vs SB 실측 빈도) · " +
      "GTO Gecko·RiverOdds(수비 빈도 앵커) · GTO Wizard 블로그·FreeBetRange" +
      "(IP 수비·스퀴즈 원칙) · 888poker·Run It Once(vs 3벳 빈도) + " +
      "자체 교육 프리셋 레인지 (2026-08 수집)",
    phase2: "수비 조합과 시나리오는 계속 추가될 예정입니다.",
  },
  hi: {

    modeRfi: "Open (RFI)",
    modeDefend: "Open के सामने",
    mode3bet: "3-bet के सामने (open के बाद)",
    mode4bet: "4-bet के सामने (3-bet के बाद)",
    intro4bet:
      "आपके 3-bet पर 4-bet आने के बाद की रणनीति: लाल = 5-bet (all-in), हरा = call, बाकी = fold। आवृत्तियाँ आपके 3-bet कर चुकने की शर्त पर हैं, इसलिए जिन हैंड से आप 3-bet नहीं करते, वे खाली हैं। आधार: 6-max cash, 100bb। 4-bet साइज़: BB का 11bb 3-bet → 24bb, SB का 10bb 3-bet → 22bb, बाद की पोज़िशन (CO·BTN) का 7.5bb 3-bet → 19bb, SB open के ख़िलाफ़ BB का 9bb 3-bet → 22bb।",
    legend5bet: "5-bet (all-in)",
    legendCond4bet: "खाली = इस हैंड से 3-bet नहीं होता",
    stat5bet: "5-bet %",
    statContinue4bet: "आगे खेलने का % (3-bet range में से)",
    copy5bet: "5-bet range कॉपी करें",
    note4bet:
      "ये आँकड़े आपकी 3-bet range के हिस्से हैं। 100bb पर 5-bet लगभग हमेशा all-in होता है। Value के लिए मुख्य हैंड AA·KK हैं (कभी call करके trap)। Bluffs वाली BTN·SB 4-bet के ख़िलाफ़ QQ·AK भी 5-bet मिलाते हैं, लेकिन सीमित CO·HJ·UTG 4-bet के ख़िलाफ़ call करते हैं (UTG 4-bet के ख़िलाफ़ KK भी call करता है)। Call का फ़ैसला pot odds से नहीं, equity realization से होता है: पोज़िशन वाली तरफ़ (जब BTN·CO ने 3-bet किया हो) TT·AJs जैसे मध्यम हैंड तक call बढ़ाती है (UTG 4-bet के ख़िलाफ़ सिर्फ़ JJ·TT तक), bluffs से भरी SB 4-bet का सामना करने वाला BB vs SB इसे और बढ़ाकर 99–66·ATs·KQs·AJo–ATo तक ले जाता है, जबकि OOP से 3-bet करने वाला BB सीमित CO·HJ·UTG 4-bet के ख़िलाफ़ मुख्यतः QQ·JJ·AK तक सीमित रहता है (bluffs वाली BTN 4-bet के ख़िलाफ़ TT–77·AJs–ATs·AQo तक)। विरोधी की 4-bet range में A5s–A4s जैसे bluffs भी हैं, इसलिए हर हैंड fold करना सही नहीं होगा।",
    how4bet2: "लाल और हरे हिस्से के बाद बचा खाली हिस्सा fold है। दोनों रंग वाले खाने में 5-bet और call मिलते हैं। 3-bet range से बाहर के हैंड इस स्थिति तक नहीं पहुँचते, इसलिए उनके खाने खाली हैं।",
    intro3bet:
      "आपके open-raise पर 3-bet आने के बाद की रणनीति: लाल = 4-bet, हरा = call, बाकी = fold। आवृत्तियाँ आपके open कर चुकने की शर्त पर हैं, इसलिए जिन हैंड से आप open नहीं करते, वे खाली हैं। आधार: 6-max cash, 100bb, 2.5bb open (SB से 3bb); 3-bet BB से 11bb और SB से 10bb (SB open के ख़िलाफ़ BB 9bb), आपके बाद की पोज़िशन से 7.5bb।",
    legend4bet: "4-bet",
    legendCond: "खाली = इस हैंड से open नहीं होता",
    stat4bet: "4-bet %",
    statContinue: "आगे खेलने का % (open range में से)",
    copy4bet: "4-bet range कॉपी करें",
    note3bet:
      "ये आँकड़े आपकी opening range के हिस्से हैं, सभी हैंड के नहीं। 4-bet की value range मुख्यतः QQ+/AK है (UTG open में मुख्यतः AA-KK, और QQ ज़्यादातर call), जिसमें A5s-A4s जैसे कुछ bluffs मिलते हैं (SB open में bluffs ज़्यादा, AJo और KQo जैसे offsuit broadways भी)। calling range का आधार pairs और suited broadways हैं; OOP होने पर यह उसी opener की IP calling range से छोटी रहती है। UTG open में connectors से call कम होता है (कुछ T9s, और BTN के 3-bet के ख़िलाफ़ थोड़ा 98s); बाकी positions में ज़्यादा connectors call में मिलते हैं।",
    squeezeNote: "Opener और caller दोनों pot में हों, तब किया गया 3-bet squeeze कहलाता है (यहाँ लगभग 11–12bb)। Caller की मौजूदगी में कुल defend range heads-up से छोटी होती है और 3-bet में value हैंड का हिस्सा बढ़ता है। Overcall में ऐसे suited, connected हैंड काम आते हैं जो multiway pot में nuts बना सकें।",
    how3bet2: "लाल और हरे हिस्से के बाद बचा खाली हिस्सा fold है। दोनों रंग वाले खाने में 4-bet और call मिलते हैं। Opening range से बाहर के हैंड इस स्थिति तक नहीं पहुँचते, इसलिए उनके खाने खाली हैं।",
    intro: "पोज़िशन के हिसाब से opening ranges (RFI): आपके पहले सभी fold कर दें, तो किन हैंड से raise करें? आधार: 6-max cash, 100bb, 2.5bb open। आंशिक रूप से भरे खाने उन सीमांत हैंड को दिखाते हैं जिन पर सार्वजनिक स्रोतों में मतभेद है (भराव की ऊँचाई = open करने की सलाह देने वाले स्रोतों का अनुपात)।",
    provenanceNote: "सार्वजनिक स्रोतों की सहमति + आंतरिक निष्कर्षों पर आधारित चार्ट; सॉल्वर की गणना का नतीजा नहीं। स्रोत नीचे «यह चार्ट कैसे बनाया गया?» में देखें।",
    introDefend: "आपसे पहले किसी के open-raise करने पर की रणनीति — आम matchups। लाल = 3-bet, हरा = call; दोनों रंगों की कुल ऊँचाई defend की आवृत्ति है। आधार: 6-max cash, 100bb, 2.5bb open (SB से 3bb)।",
    legendOpen: "Open (100%)",
    legendMixed: "सीमांत हैंड (भराव की ऊँचाई = open की सलाह देने वाले स्रोतों का अनुपात)",
    legendFold: "Fold",
    legend3bet: "3-bet",
    legendCall: "Call",
    legendMixedDefend: "भराव की ऊँचाई = आवृत्ति (2 रंग = मिश्रण)",
    stat3bet: "3-bet %",
    statCall: "Call %",
    statTotal: "कुल defend",
    copy3bet: "3-bet range कॉपी करें",
    copyCall: "Call range कॉपी करें",
    sbNote: "BTN के open के सामने SB की रणनीति मुख्यतः 3-bet या fold है। आप OOP हैं और BB की बारी भी बाकी है; call करने पर दोनों मुश्किलें साथ आती हैं।",
    ipNote: "IP होने पर भी early-position opener की range मज़बूत होती है। Call करने से पीछे बचे blinds के squeeze का जोखिम भी रहता है। इसलिए IP defend range छोटी और 3-bet पर केंद्रित रहती है; calls मुख्यतः pairs और premium suited हैंड से होते हैं।",
    statPercent: "Open %",
    statCombos: "Open किए गए combos",
    statHands: "Open किए गए हैंड",
    statMixed: "सीमांत हैंड",
    copy: "Range टेक्स्ट कॉपी करें",
    copied: "✓ कॉपी हो गया",
    sendOop: "① OOP Range में भेजें",
    sendIp: "② IP Range में भेजें",
    howTitle: "इसे कैसे पढ़ें",
    how1: "ऊपर बाएँ से नीचे दाएँ जाने वाली तिरछी लाइन पर pairs हैं। उसके ऊपर (दाएँ) suited और नीचे (बाएँ) offsuit हैंड हैं।",
    // hi: consensus-source disagreement is not proof of a solver-derived near-indifference EV.
    how2: "आंशिक रूप से भरे खाने उन सीमांत हैंड को दिखाते हैं जिन्हें open करना चाहिए या नहीं, इस पर स्रोतों में मतभेद है। भराव की ऊँचाई open करने की सलाह देने वाले स्रोतों का अनुपात है। यह न तो कितनी बार open करना है, इसका निर्देश है और न ही सॉल्वर से रणनीति की गणना का नतीजा।",
    how3: "[Range में भेजें] बटन यह range [अपना स्पॉट] के range editor में लोड करते हैं। फिर postflop रणनीति की गणना खुद करके देखें।",
    howDefend2: "लाल और हरे हिस्से के बाद बचा खाली हिस्सा fold है। दोनों रंग वाले खाने में दिए गए अनुपात से 3-bet और call मिलते हैं।",
    howDefend3: "कॉपी की गई range को [अपना स्पॉट] के range इनपुट (① / ②) में पेस्ट करें और इस defend range के साथ postflop रणनीति की गणना करें।",
    sourceTitle: "यह चार्ट कैसे बनाया गया?",
    sourceBody: "हमने मुफ़्त उपलब्ध कई GTO स्रोतों की हैंड-दर-हैंड तुलना करके एक consensus range बनाई। जिन सीमांत हैंड पर स्रोतों में मतभेद था, उन्हें open करने की सलाह देने वाले स्रोतों के अनुपात (75/50/25%) से दिखाया गया। BTN और SB को इस ऐप के अभ्यास स्पॉट में इस्तेमाल होने वाली solver-verified ranges से भी मिलाया गया।",
    sourceList: "तुलना किए गए सार्वजनिक स्रोत: nlh.poker · Preflop Wizard · HoldemPro · The Felt (about-poker.com) · BeyondGTO · ThinkGTO (BB vs SB की solved frequencies) · GTO Gecko · RiverOdds (defense anchors) · GTO Wizard blog · FreeBetRange (IP defense और squeeze के सिद्धांत) · 888poker · Run It Once (3-bet के सामने आवृत्तियाँ) + हमारे अभ्यास स्पॉट की ranges (संग्रह: 2026-08)",
    phase2: "आगे और matchups व स्थितियाँ जोड़ी जाएँगी।",
  },
  en: {
    modeRfi: "Opening (RFI)",
    modeDefend: "vs Open (Defense)",
    mode3bet: "vs 3-bet (after opening)",
    mode4bet: "vs 4-bet (after 3-betting)",
    intro4bet:
      "How to respond when your 3-bet gets 4-bet — red is 5-bet (all-in), green is call, everything else is a fold. Frequencies are conditional on having 3-bet, so hands you never 3-bet are blank. 6-max cash, 100bb. 4-bet sizes: BB 3-bets 11bb → 24bb · SB 3-bets 10bb → 22bb · later positions (CO·BTN) 3-bet 7.5bb → 19bb · BB vs an SB open 3-bets 9bb → 22bb.",
    legend5bet: "5-bet (all-in)",
    legendCond4bet: "Blank = never 3-bet in the first place",
    stat5bet: "5-bet %",
    statContinue4bet: "Continue % (of 3-bets)",
    copy5bet: "Copy 5-bet range",
    note4bet:
      "Stats are % of your 3-bet range. At 100bb the 5-bet is effectively a single all-in size — value is AA·KK (occasionally trapping by calling); QQ·AK mix in 5-bets only against bluff-laden BTN·SB 4-bets and call against the narrow CO·HJ·UTG 4-bets (vs a UTG 4-bet even KK calls). Calling is about equity realization, not pot odds: with position (BTN·CO 3-bettor) calls widen to medium hands like TT·AJs (vs a UTG 4-bet only JJ·TT), and BB vs SB, facing a bluff-heavy SB 4-bet, widens further to 99-66·ATs·KQs·AJo-ATo; the out-of-position BB 3-bettor keeps it to QQ·JJ·AK against the narrow CO·HJ·UTG 4-bets (against the bluff-laden BTN 4-bet, down to TT-77·AJs-ATs·AQo). Fold everything? No — the 4-bet range contains bluffs like A5s-A4s.",
    how4bet2:
      "If red + green don't fill the cell, the rest is folded. Cells with both " +
      "colors mix 5-bets and calls. Hands outside the 3-betting range never " +
      "face this spot, so they are blank.",
    intro3bet:
      "How to respond when your open-raise gets 3-bet — red is 4-bet, green is call, everything else is a fold. Frequencies are conditional on having opened, so hands you never open are blank. 6-max cash, 100bb, 2.5bb open (3bb for SB opens); 3-bets are 11bb from the BB and 10bb from the SB (9bb for BB vs an SB open), and 7.5bb from positions behind you.",
    legend4bet: "4-bet",
    legendCond: "Blank = never opened in the first place",
    stat4bet: "4-bet %",
    statContinue: "Continue % (of opens)",
    copy4bet: "Copy 4-bet range",
    note3bet:
      "The stats are shares of your opening range, not of all hands. 4-bet value centers on QQ+/AK (AA-KK when UTG opens, with QQ mostly calling), with a few bluffs like A5s-A4s mixed in (more when the SB opens, including offsuit broadways like AJo and KQo). The calling range is built on pairs and suited broadways; out of position it is narrower than the same opener's in-position range. Connectors rarely call when UTG opens (some T9s, plus a little 98s against a BTN 3-bet); from the other seats, more of them are mixed into the calls.",
    squeezeNote:
      "A squeeze is a 3-bet with both an opener and a caller in the pot (about " +
      "11-12bb here). The caller makes total defense tighter than heads-up and " +
      "pushes the 3-bet toward value. Overcalls favor suited, connected hands " +
      "that can make the nuts multiway.",
    how3bet2:
      "If red + green don't fill the cell, the rest is folded. Cells with both " +
      "colors mix 4-bets and calls. Hands outside the opening range never face " +
      "this spot, so they are blank.",
    intro: "Opening ranges by position (RFI) — which hands should you raise when everyone folds to you? Based on 6-max cash, 100bb, 2.5bb open. Partially filled cells mark borderline hands where public sources disagree on opening (fill height = share of sources favoring an open).",
    provenanceNote: "Public-source consensus + internal derivation — not solver output. See “How was this chart built?” below.",
    introDefend:
      "How to respond when someone open-raises before you — the most " +
      "common matchups. Red is 3-bet, green is call, and the stacked height is " +
      "your total defend frequency. 6-max cash, 100bb, 2.5bb open (3bb for SB opens).",
    legendOpen: "Open (100%)",
    legendMixed: "Borderline hands (fill = share of sources favoring an open)",
    legendFold: "Fold",
    legend3bet: "3-bet",
    legendCall: "Call",
    legendMixedDefend: "Fill height = frequency (split cells are mixed)",
    stat3bet: "3-bet %",
    statCall: "Call %",
    statTotal: "Total defend",
    copy3bet: "Copy 3-bet range",
    copyCall: "Copy call range",
    sbNote:
      "In the SB you're essentially 3-bet-or-fold against a BTN open — you're " +
      "out of position with BB still left to act, so calling saddles you with " +
      "both disadvantages at once.",
    ipNote:
      "Even with position, an early-position opening range is strong, and " +
      "calling risks a squeeze from the blinds still left to act. In-position " +
      "defense is therefore a narrow, 3-bet-centric range, with calls mostly " +
      "limited to pairs and premium suited hands.",
    statPercent: "Open %",
    statCombos: "Combos opened",
    statHands: "Hands opened",
    statMixed: "Borderline hands",
    copy: "Copy range text",
    copied: "✓ Copied",
    sendOop: "① Send to OOP Range",
    sendIp: "② Send to IP Range",
    howTitle: "How to read this",
    how1: "The top-left to bottom-right diagonal is pairs; above it (right) is suited, below it (left) is offsuit.",
    how2: "Partially filled cells mark borderline hands where sources disagree on whether to open. Fill height represents the share of sources favoring an open, not a solver result.",
    how3: "The [Send to Range] buttons load this range into the custom-spot range editor — try solving the postflop play yourself.",
    howDefend2:
      "If red + green don't fill the whole cell, the rest is folded. Cells showing both colors mix 3-bets and calls at those ratios.",
    howDefend3:
      "Paste a copied range into the custom-spot range inputs (① / ②) to solve the postflop play with this defense range yourself.",
    sourceTitle: "How was this chart built?",
    sourceBody: "We cross-checked several freely published GTO resources hand by hand to build a consensus range, marking borderline hands the sources disagree on with the share of sources favoring an open (75/50/25%). BTN and SB were also checked against the solver-verified ranges used by this app's Study Spots.",
    sourceList:
      "Public sources cross-checked: nlh.poker · Preflop Wizard · HoldemPro · " +
      "The Felt (about-poker.com) · BeyondGTO · ThinkGTO (BB vs SB solved frequencies) · " +
      "GTO Gecko · RiverOdds (defense anchors) · GTO Wizard blog · FreeBetRange " +
      "(IP defense & squeeze principles) · 888poker · Run It Once (vs 3-bet " +
      "frequencies) + our own study-spot ranges (collected 2026-08)",
    phase2: "We'll keep adding more matchups and scenarios.",
  },
  ja: {
    modeRfi: "オープン (RFI)",
    modeDefend: "vs オープン",
    mode3bet: "vs 3ベット",
    mode4bet: "vs 4ベット",
    intro4bet:
      "自分が3ベットした後に4ベットを受けたときの対応です — 赤は5ベット（オールイン）、緑はコール、残りはフォールドです。頻度は「3ベットした場合」を基準としているため、3ベットしないハンドは空欄です。6maxキャッシュゲーム100bbが基準です。4ベットサイズ：BBの3ベット11bb → 24bb・SBの3ベット10bb → 22bb・後ろのポジション（CO・BTN）の3ベット7.5bb → 19bb・SBのオープンに対するBBの3ベット9bb → 22bb。",
    legend5bet: "5ベット（オールイン）",
    legendCond4bet: "空欄 = そもそも3ベットしない",
    stat5bet: "5ベット率",
    statContinue4bet: "継続（3ベット比）",
    copy5bet: "5ベットレンジをコピー",
    note4bet:
      "統計は「3ベットレンジに対する」割合です。100bbでは5ベットは実質オールイン一択です — バリューはAA・KKが中心（まれにコールでトラップ）で、ブラフが混ざるBTN・SBの4ベットに対してはQQ・AKも5ベットを混ぜますが、狭いCO・HJ・UTGの4ベットに対してはコールします（UTGの4ベットにはKKもコール）。コールの基準はポットオッズではなくエクイティ実現率です。ポジションがある側（BTN・COが3ベットした場合）はTT・AJsのような中くらいのハンドまでコールを広げ（UTGの4ベットに対してはJJ・TTまで）、ブラフの多いSBの4ベットを受けるBB vs SBはさらに99-66・ATs・KQs・AJo-AToまで広げ、ポジションのないBBの3ベットは狭いCO・HJ・UTGの4ベットに対してQQ・JJ・AK中心に絞ります（ブラフが混ざるBTNの4ベットに対してはTT-77・AJs-ATs・AQoまで）。相手の4ベットにはA5s-A4sのようなブラフも混ざっているので、すべてを降りるわけではありません。",
    how4bet2:
      "赤＋緑がマスを満たさない分はフォールドです。両色が重なるマスは5ベットとコールを" +
      "混合します。3ベットレンジにないハンドはこの状況自体が起こらないため空欄です。",
    intro3bet:
      "自分がオープンレイズした後に3ベットを受けたときの対応です — 赤は4ベット、緑はコール、残りはフォールドです。頻度は「オープンした場合」を基準としているため、オープンしないハンドは空欄です。6maxキャッシュゲーム100bb、オープン2.5bb（SBオープンは3bb）、3ベットはBBから11bb・SBから10bb（SBのオープンに対するBBは9bb）・後ろのポジションから7.5bbが基準です。",
    legend4bet: "4ベット",
    legendCond: "空欄 = そもそもオープンしない",
    stat4bet: "4ベット率",
    statContinue: "継続（オープン比）",
    copy4bet: "4ベットレンジをコピー",
    note3bet:
      "統計は全ハンドではなく「オープンレンジに対する」割合です。4ベットのバリューはQQ+/AKが中心で（UTGオープンはAA・KK中心、QQはコール主体）、A5s-A4sのようなブラフを少量混ぜます（SBオープンはAJo・KQoのようなオフスートのブロードウェイのブラフまで多め）。コールはペア・スーテッドブロードウェイが骨格で、ポジションがなければ同じオープン位置でポジションがあるときより狭くなります。コネクターのコールはUTGオープンでは少なく（T9sの一部と、BTNの3ベットに対する98sの少量）、それ以外のポジションではより多く混ざります。",
    squeezeNote:
      "スクイーズ = オープンとコーラーが両方いる状況での3ベット（ここでは約11〜12bb）です。" +
      "コーラーがいるとヘッズアップのディフェンスより全体の続行は狭くなり、3ベットは" +
      "バリュー中心になります。オーバーコールはマルチウェイでナッツを作れる" +
      "スーテッドコネクター系のハンドが中心です。",
    how3bet2:
      "赤＋緑がマスを満たさない分はフォールドです。両色が重なるマスは4ベットとコールを" +
      "混合します。オープンレンジにないハンドはこの状況自体が起こらないため空欄です。",
    intro: "ポジション別のオープンレンジ（RFI）です — 前の全員がフォールドしたとき、どのハンドでレイズすべきでしょうか？6maxキャッシュゲーム100bb、オープン2.5bbが基準です。部分的な塗りは公開資料で判断が分かれる境界ハンドを表します（塗りの高さ＝オープンを推す資料の割合）。",
    provenanceNote: "公開資料の合意＋内部導出。ソルバーの計算結果ではありません。出典は下の「このレンジ表はどうやって作られていますか？」。",
    introDefend:
      "相手が先にオープンレイズしたときの対応 — よく出る組み合わせです。" +
      "赤は3ベット、緑はコール、2色を積み上げた高さがディフェンス頻度です。" +
      "6maxキャッシュゲーム100bb、オープン2.5bb（SBオープンは3bb）が基準です。",
    legendOpen: "オープン (100%)",
    legendMixed: "境界ハンド（高さ＝オープンを推す資料の割合）",
    legendFold: "フォールド",
    legend3bet: "3ベット",
    legendCall: "コール",
    legendMixedDefend: "塗りの高さ = 頻度（2色のマスはその比率で混合）",
    stat3bet: "3ベット率",
    statCall: "コール率",
    statTotal: "ディフェンス合計",
    copy3bet: "3ベットレンジをコピー",
    copyCall: "コールレンジをコピー",
    sbNote:
      "SBはBTNのオープンに対して実質「3ベットかフォールド」で対応します — ポジションがなく、" +
      "BBがまだ後ろに残っているため、コールは2つの不利を同時に抱えることになるからです。",
    ipNote:
      "ポジションがあっても、アーリーポジションのオープンはレンジが強く、コールすると" +
      "後ろに残るブラインドのスクイーズのリスクも抱えます。そのためIPのディフェンスは" +
      "3ベット中心の狭いレンジになり、コールはペアと最上位のスーテッドが中心になります。",
    statPercent: "オープン率",
    statCombos: "オープンコンボ",
    statHands: "オープンハンド",
    statMixed: "境界ハンド",
    copy: "レンジテキストをコピー",
    copied: "✓ コピーしました",
    sendOop: "① OOPレンジへ送る",
    sendIp: "② IPレンジへ送る",
    howTitle: "読み方",
    how1: "左上→右下の対角線がペア、その上（右側）がスーテッド、下（左側）がオフスートです。",
    how2: "部分的な塗りは、オープンするかどうかで資料の判断が分かれる境界ハンドです。塗りの高さはオープンを推す資料の割合であり、実際にオープンする割合やソルバーの戦略計算結果ではありません。",
    how3: "[レンジへ送る]を押すと、このレンジがカスタムスポットのレンジ入力に読み込まれます — フロップ以降を自分で計算してみましょう。",
    howDefend2:
      "赤＋緑がマスを満たさない分はフォールドが混ざるハンドです。両色が重なるマスは3ベットとコールをその比率で混合します。",
    howDefend3:
      "コピーしたレンジをカスタムスポットの①/②のレンジ入力に貼り付けると、このディフェンスレンジでフロップ以降を自分で計算できます。",
    sourceTitle: "このレンジ表はどうやって作られていますか？",
    sourceBody: "公開されている無料のGTO資料を複数、ハンド単位で相互検証して「合意レンジ」を作り、資料ごとに判断が分かれる境界ハンドはオープンを推す資料の割合（75/50/25%）で表記しました。BTN・SBは、本アプリの学習スポットに使われているソルバー検証済みレンジとも照合しています。",
    sourceList:
      "相互検証に使った公開資料：nlh.poker・Preflop Wizard・HoldemPro・" +
      "The Felt (about-poker.com)・BeyondGTO・ThinkGTO（BB vs SBの実測頻度）・" +
      "GTO Gecko・RiverOdds（ディフェンス頻度のアンカー）・GTO Wizardブログ・FreeBetRange" +
      "（IPディフェンス・スクイーズの原則）・888poker・Run It Once（vs 3ベット頻度） + " +
      "自社の学習プリセットレンジ（2026-08収集）",
    phase2: "組み合わせとシナリオは今後も追加していく予定です。",
  },
  es: {
    modeRfi: "Open (RFI)",
    modeDefend: "vs Open (defensa)",
    mode3bet: "vs 3-bet (tras abrir)",
    mode4bet: "vs 4-bet (tras 3-betear)",
    intro4bet:
      "Cómo responder cuando tu 3-bet recibe un 4-bet — el rojo es 5-bet (all-in), el verde es call y el resto se retira. Las frecuencias son condicionales a haber 3-beteado, así que las manos que nunca 3-beteas quedan en blanco. Cash 6-max, 100bb. Tamaños de 4-bet: la BB 3-betea 11bb → 24bb · la SB 3-betea 10bb → 22bb · las posiciones posteriores (CO·BTN) 3-betean 7.5bb → 19bb · la BB contra un open de la SB 3-betea 9bb → 22bb.",
    legend5bet: "5-bet (all-in)",
    legendCond4bet: "En blanco = nunca se 3-betea",
    stat5bet: "% de 5-bet",
    statContinue4bet: "Continúa (de los 3-bets)",
    copy5bet: "Copiar rango de 5-bet",
    note4bet:
      "Las estadísticas son proporciones de tu rango de 3-bet. A 100bb el 5-bet es en la práctica all-in — el valor se centra en AA·KK (a veces solo pagando para tender una trampa); QQ·AK mezclan 5-bets solo contra los 4-bets de BTN·SB, que llevan bluffs, y pagan contra los 4-bets estrechos de CO·HJ·UTG (contra un 4-bet de UTG incluso KK paga). Los calls se guían por la realización, no por las pot odds: con posición (si 3-betearon BTN·CO) los calls se amplían a manos medias como TT·AJs (contra un 4-bet de UTG, solo hasta JJ·TT), y la BB vs SB, ante un 4-bet de SB cargado de bluffs, amplía aún más hasta 99-66·ATs·KQs·AJo-ATo; la BB, que 3-betea fuera de posición, se limita a QQ·JJ·AK contra los 4-bets estrechos de CO·HJ·UTG (contra el 4-bet de BTN, que lleva bluffs, llega hasta TT-77·AJs-ATs·AQo). Pero no lo foldees todo: el rango de 4-bet mezcla bluffs como A5s-A4s.",
    how4bet2:
      "Si el rojo + verde no llenan la celda, el resto se retira. Las celdas con ambos colores " +
      "mezclan 5-bets y calls. Las manos fuera del rango de 3-bet nunca enfrentan este spot, " +
      "por eso están en blanco.",
    intro3bet:
      "Cómo responder cuando tu open-raise recibe un 3-bet — el rojo es 4-bet, el verde es call y el resto se retira. Las frecuencias son condicionales a haber abierto, así que las manos que nunca abres quedan en blanco. Cash 6-max, 100bb, open de 2.5bb (3bb para opens de SB); 3-bet de 11bb desde la BB y de 10bb desde la SB (9bb de la BB contra un open de la SB) y de 7.5bb desde posiciones posteriores.",
    legend4bet: "4-bet",
    legendCond: "En blanco = nunca se abre",
    stat4bet: "% de 4-bet",
    statContinue: "Continúa (de los opens)",
    copy4bet: "Copiar rango de 4-bet",
    note3bet:
      "Las estadísticas son proporciones de tu rango de apertura, no de todas las manos. El valor del 4-bet se centra en QQ+/AK (si abres desde UTG, en AA-KK, y QQ va sobre todo a call), con algunos bluffs como A5s-A4s (más si abres desde la SB, incluidos broadways offsuit como AJo y KQo). El rango de call se apoya en pares y broadways suited; sin posición es más estrecho que el del mismo abridor con posición. Los conectores pagan poco cuando abre UTG (algo de T9s y un poco de 98s ante un 3-bet del BTN); desde las demás posiciones, se mezclan más en el call.",
    squeezeNote:
      "Un squeeze es un 3-bet con un opener y un caller ya en el bote (aquí de unos 11-12bb). " +
      "El caller hace que la defensa total sea más estrecha que en heads-up y empuja el 3-bet " +
      "hacia el valor. Los overcalls favorecen manos suited y conectadas que pueden ligar los nuts multiway.",
    how3bet2:
      "Si el rojo + verde no llenan la celda, el resto se retira. Las celdas con ambos colores " +
      "mezclan 4-bets y calls. Las manos fuera del rango de apertura nunca enfrentan este spot, " +
      "por eso están en blanco.",
    intro: "Rangos de apertura por posición (RFI) — ¿con qué manos deberías subir cuando todos se retiran antes que tú? Basado en cash 6-max, 100bb, open de 2.5bb. Las celdas parcialmente llenas indican manos límite sobre las que las fuentes públicas difieren (altura = proporción de fuentes que recomiendan abrir).",
    provenanceNote: "Tabla basada en el consenso de fuentes públicas + deducciones internas; no es un resultado calculado por un solver. Fuentes abajo, en «¿Cómo se construyó esta tabla?».",
    introDefend:
      "Cómo responder cuando alguien abre antes que tú — los enfrentamientos más comunes. El rojo " +
      "es 3-bet, el verde es call, y la altura total de la barra es tu frecuencia de defensa. " +
      "Cash 6-max, 100bb, open de 2.5bb (3bb para opens de SB).",
    legendOpen: "Open (100%)",
    legendMixed: "Manos límite (altura = proporción de fuentes que recomiendan abrir)",
    legendFold: "Fold",
    legend3bet: "3-bet",
    legendCall: "Call",
    legendMixedDefend: "Altura del relleno = frecuencia (las celdas divididas son mixtas)",
    stat3bet: "% de 3-bet",
    statCall: "% de call",
    statTotal: "Defensa total",
    copy3bet: "Copiar rango de 3-bet",
    copyCall: "Copiar rango de call",
    sbNote:
      "La SB juega prácticamente 3-bet-o-fold contra un open del BTN — estás fuera de posición " +
      "y la BB todavía queda por hablar, así que pagar carga con las dos desventajas a la vez.",
    ipNote:
      "Incluso con posición, un open de posición temprana es un rango fuerte, y pagar te expone " +
      "a un squeeze de las ciegas que quedan por hablar. La defensa en posición es, por eso, un " +
      "rango estrecho centrado en el 3-bet, con calls limitados sobre todo a pares y las mejores manos suited.",
    statPercent: "% de open",
    statCombos: "Combos abiertos",
    statHands: "Manos que abres",
    statMixed: "Manos límite",
    copy: "Copiar texto del rango",
    copied: "✓ Copiado",
    sendOop: "① Enviar al rango OOP",
    sendIp: "② Enviar al rango IP",
    howTitle: "Cómo leerlo",
    how1: "La diagonal de arriba-izquierda a abajo-derecha son los pares; arriba (derecha) es suited, abajo (izquierda) es offsuit.",
    how2: "Las celdas parcialmente llenas indican manos límite sobre las que las fuentes difieren en si conviene abrir. La altura refleja la proporción de fuentes que recomiendan abrir; no indica cuántas veces debes abrir ni procede de un cálculo de estrategia del solver.",
    how3: "Los botones [Enviar al rango] cargan este rango en el editor del spot personalizado — intenta resolver tú mismo el juego postflop.",
    howDefend2:
      "Si el rojo + verde no llenan toda la celda, el resto se retira. Las celdas con ambos colores mezclan 3-bets y calls en esas proporciones.",
    howDefend3:
      "Pega un rango copiado en los campos de rango del spot personalizado (① / ②) para resolver tú mismo el postflop con este rango de defensa.",
    sourceTitle: "¿Cómo se construyó esta tabla?",
    sourceBody: "Cotejamos a mano varios recursos GTO publicados gratuitamente para construir un rango de consenso, marcando las manos límite en las que las fuentes difieren con la proporción de fuentes que recomiendan abrir (75/50/25%). BTN y SB también se contrastaron con los rangos verificados por solver que usan los Spots de estudio de esta app.",
    sourceList:
      "Fuentes públicas cotejadas: nlh.poker · Preflop Wizard · HoldemPro · " +
      "The Felt (about-poker.com) · BeyondGTO · ThinkGTO (frecuencias resueltas de BB vs SB) · " +
      "GTO Gecko · RiverOdds (anclas de defensa) · blog de GTO Wizard · FreeBetRange " +
      "(defensa IP y principios de squeeze) · 888poker · Run It Once (frecuencias vs 3-bet) + " +
      "nuestros propios rangos de estudio (recopilado 2026-08)",
    phase2: "Se seguirán agregando más enfrentamientos y escenarios.",
  },
  pt: {
    modeRfi: "Open (RFI)",
    modeDefend: "vs Open (defesa)",
    mode3bet: "vs 3-bet (depois de abrir)",
    mode4bet: "vs 4-bet (depois do 3-bet)",
    intro4bet:
      "Como responder quando o seu 3-bet leva um 4-bet — o vermelho é 5-bet (all-in), o verde é call e o resto dá fold. As frequências são condicionais a ter dado 3-bet, então as mãos com que você nunca dá 3-bet ficam em branco. Cash 6-max, 100bb. Tamanhos de 4-bet: a BB dá 3-bet de 11bb → 24bb · a SB dá 3-bet de 10bb → 22bb · as posições posteriores (CO·BTN) dão 3-bet de 7,5bb → 19bb · a BB contra um open da SB dá 3-bet de 9bb → 22bb.",
    legend5bet: "5-bet (all-in)",
    legendCond4bet: "Em branco = nunca dá 3-bet",
    stat5bet: "% de 5-bet",
    statContinue4bet: "% de continuação (dos 3-bets)",
    copy5bet: "Copiar range de 5-bet",
    note4bet:
      "As estatísticas são proporções do seu range de 3-bet. Com 100bb o 5-bet é na prática all-in — o valor se concentra em AA·KK (às vezes só pagando para armar uma armadilha); QQ·AK misturam 5-bets só contra os 4-bets de BTN·SB, que trazem blefes, e pagam contra os 4-bets estreitos de CO·HJ·UTG (contra um 4-bet de UTG até KK paga). Os calls se guiam pela realização de equity, não pelas pot odds: com posição (quando BTN·CO deram o 3-bet) os calls se ampliam para mãos médias como TT·AJs (contra um 4-bet de UTG, só até JJ·TT), e a BB vs SB, diante de um 4-bet do SB cheio de blefes, amplia ainda mais até 99-66·ATs·KQs·AJo-ATo; a BB, que dá 3-bet fora de posição, fica em QQ·JJ·AK contra os 4-bets estreitos de CO·HJ·UTG (contra o 4-bet de BTN, que traz blefes, vai até TT-77·AJs-ATs·AQo). Mas não dê fold em tudo, porque o range de 4-bet mistura blefes como A5s-A4s.",
    how4bet2:
      "Se o vermelho + verde não preencherem a célula, o resto dá fold. As células com as duas cores " +
      "misturam 5-bets e calls. As mãos fora do range de 3-bet nunca enfrentam este spot, " +
      "por isso estão em branco.",
    intro3bet:
      "Como responder quando o seu open-raise leva um 3-bet — o vermelho é 4-bet, o verde é call e o resto dá fold. As frequências são condicionais a ter aberto, então as mãos com que você nunca abre ficam em branco. Cash 6-max, 100bb, open de 2,5bb (3bb para opens do SB); 3-bet de 11bb do BB e de 10bb do SB (9bb do BB contra um open do SB) e de 7,5bb das posições posteriores.",
    legend4bet: "4-bet",
    legendCond: "Em branco = nunca abre",
    stat4bet: "% de 4-bet",
    statContinue: "% de continuação (dos opens)",
    copy4bet: "Copiar range de 4-bet",
    note3bet:
      "As estatísticas são proporções do seu range de abertura, não de todas as mãos. O valor do 4-bet se concentra em QQ+/AK (abrindo do UTG, em AA-KK, com QQ indo mais para o call), com alguns blefes como A5s-A4s (mais abrindo do SB, incluindo broadways offsuit como AJo e KQo). O range de call se apoia em pares e broadways suited; sem posição, fica mais estreito que o do mesmo abridor com posição. Os connectors pagam pouco quando o UTG abre (parte do T9s e um pouco de 98s contra 3-bet do BTN); nas demais posições, entram mais no call.",
    squeezeNote:
      "Um squeeze é um 3-bet com um opener e um caller já no pote (aqui de uns 11-12bb). " +
      "O caller faz a defesa total ficar mais estreita que no heads-up e empurra o 3-bet " +
      "para o valor. Os overcalls favorecem mãos suited e conectadas que podem ligar os nuts multiway.",
    how3bet2:
      "Se o vermelho + verde não preencherem a célula, o resto dá fold. As células com as duas cores " +
      "misturam 4-bets e calls. As mãos fora do range de abertura nunca enfrentam este spot, " +
      "por isso estão em branco.",
    intro: "Ranges de abertura por posição (RFI) — com que mãos você deve abrir quando todos dão fold antes de você? Baseado em cash 6-max, 100bb, open de 2,5bb. As células parcialmente preenchidas indicam mãos limítrofes sobre as quais as fontes públicas divergem (altura do preenchimento = proporção de fontes que recomendam abrir).",
    provenanceNote: "Tabela baseada no consenso de fontes públicas + deduções internas; não é um resultado calculado por um solver. Fontes abaixo, em «Como esta tabela foi montada?».",
    introDefend:
      "Como responder quando alguém abre antes de você — os confrontos mais comuns. O vermelho " +
      "é 3-bet, o verde é call, e a altura total da barra é a sua frequência de defesa. " +
      "Cash 6-max, 100bb, open de 2,5bb (3bb para opens da SB).",
    legendOpen: "Open (100%)",
    legendMixed: "Mãos limítrofes (altura = proporção de fontes que recomendam abrir)",
    legendFold: "Fold",
    legend3bet: "3-bet",
    legendCall: "Call",
    legendMixedDefend: "Altura do preenchimento = frequência (as células divididas são mistas)",
    stat3bet: "% de 3-bet",
    statCall: "% de call",
    statTotal: "Defesa total",
    copy3bet: "Copiar range de 3-bet",
    copyCall: "Copiar range de call",
    sbNote:
      "Na SB você joga praticamente 3-bet ou fold contra um open do BTN — você está fora de posição " +
      "e a BB ainda vai falar, então pagar carrega as duas desvantagens ao mesmo tempo.",
    ipNote:
      "Mesmo com posição, um open de posição inicial é um range forte, e pagar deixa você exposto " +
      "a um squeeze das blinds que ainda vão falar. Por isso a defesa em posição é um " +
      "range estreito centrado no 3-bet, com calls limitados sobretudo a pares e às melhores mãos suited.",
    statPercent: "% de open",
    statCombos: "Combos de open",
    statHands: "Mãos que você abre",
    statMixed: "Mãos limítrofes",
    copy: "Copiar texto do range",
    copied: "✓ Copiado",
    sendOop: "① Enviar para o range OOP",
    sendIp: "② Enviar para o range IP",
    howTitle: "Como ler",
    how1: "A diagonal de cima à esquerda até embaixo à direita são os pares; acima (à direita) é suited, abaixo (à esquerda) é offsuit.",
    how2: "As células parcialmente preenchidas indicam mãos limítrofes para as quais as fontes divergem sobre abrir ou não. A altura mostra a proporção de fontes que recomendam abrir; não diz quantas vezes você deve abrir nem resulta de um cálculo de estratégia feito pelo solver.",
    how3: "Os botões [Enviar para o range] carregam este range no editor do spot personalizado — tente resolver você mesmo o jogo pós-flop.",
    howDefend2:
      "Se o vermelho + verde não preencherem a célula inteira, o resto dá fold. As células com as duas cores misturam 3-bets e calls nessas proporções.",
    howDefend3:
      "Cole um range copiado nos campos de range do spot personalizado (① / ②) para resolver você mesmo o pós-flop com este range de defesa.",
    sourceTitle: "Como esta tabela foi montada?",
    sourceBody: "Cruzamos mão a mão vários materiais de GTO publicados gratuitamente para montar um range de consenso, marcando as mãos limítrofes em que as fontes divergem com a proporção de fontes que recomendam abrir (75/50/25%). BTN e SB também foram confrontados com os ranges verificados por solver que os Spots de estudo deste app usam.",
    sourceList:
      "Fontes públicas cruzadas: nlh.poker · Preflop Wizard · HoldemPro · " +
      "The Felt (about-poker.com) · BeyondGTO · ThinkGTO (frequências resolvidas de BB vs SB) · " +
      "GTO Gecko · RiverOdds (âncoras de defesa) · blog da GTO Wizard · FreeBetRange " +
      "(defesa IP e princípios de squeeze) · 888poker · Run It Once (frequências vs 3-bet) + " +
      "os nossos próprios ranges de estudo (compilado em agosto de 2026)",
    phase2: "Novos confrontos e cenários continuarão sendo adicionados.",
  },
  de: {
    modeRfi: "Open (RFI)",
    modeDefend: "vs Open (Verteidigung)",
    mode3bet: "vs 3-Bet (nach dem Open)",
    // die Bet ist weiblich (본체 브리프 §7-9 실측) → «nach der 3-Bet»
    mode4bet: "vs 4-Bet (nach der 3-Bet)",
    intro4bet:
      "Wie du reagierst, wenn deine 3-Bet eine 4-Bet kassiert – Rot ist 5-Bet (All-in), Grün ist Call, der Rest foldet. Die Frequenzen gelten unter der Bedingung, dass du 3-bettest; Hände, die du nie 3-bettest, bleiben leer. 6-max Cashgame, 100bb. 4-Bet-Größen: BB 3-bettet auf 11bb → 24bb · SB 3-bettet auf 10bb → 22bb · spätere Positionen (CO·BTN) 3-betten auf 7,5bb → 19bb · BB gegen SB-Open 3-bettet auf 9bb → 22bb.",
    legend5bet: "5-Bet (All-in)",
    legendCond4bet: "Leer = wird hier nie 3-gebettet",
    stat5bet: "5-Bet-Anteil",
    statContinue4bet: "Continue-Anteil (von den 3-Bets)",
    copy5bet: "5-Bet-Range kopieren",
    note4bet:
      "Die Statistik zeigt Anteile deiner 3-Bet-Range. Mit 100bb ist die 5-Bet praktisch immer All-in – der Value liegt bei AA·KK (manchmal nur gecallt, um eine Falle zu stellen); QQ·AK mischen 5-Bets nur gegen bluffreiche 4-Bets von BTN·SB ein und callen gegen die engen 4-Bets von CO·HJ·UTG (gegen eine UTG-4-Bet callt sogar KK). Die Calls richten sich nach der Equity-Realisierung, nicht nach den Pot Odds: Mit Position (3-Bet von BTN·CO) reichen die Calls bis zu mittleren Händen wie TT·AJs (gegen eine UTG-4-Bet nur bis JJ·TT), und BB vs SB geht gegen die bluffreiche SB-4-Bet noch weiter bis 99-66·ATs·KQs·AJo-ATo; die BB, die ohne Position 3-bettet, bleibt gegen die engen 4-Bets von CO·HJ·UTG bei QQ·JJ·AK (gegen die bluffreiche BTN-4-Bet bis hinunter zu TT-77·AJs-ATs·AQo). Aber folde nicht alles, denn die 4-Bet-Range mischt Bluffs wie A5s-A4s hinein.",
    how4bet2:
      "Füllen Rot und Grün die Zelle nicht ganz, wird der Rest gefoldet. Zellen mit beiden Farben " +
      "mischen 5-Bet und Call. Hände außerhalb der 3-Bet-Range geraten nie in diesen Spot und " +
      "bleiben deshalb leer.",
    intro3bet:
      "Wie du reagierst, wenn dein Open-Raise eine 3-Bet kassiert – Rot ist 4-Bet, Grün ist Call, der Rest foldet. Die Frequenzen gelten unter der Bedingung, dass du geöffnet hast; Hände, die du nie eröffnest, bleiben leer. 6-max Cashgame, 100bb, Open auf 2,5bb (3bb bei Opens der SB); 3-Bet aus dem BB auf 11bb, aus dem SB auf 10bb (BB gegen SB-Open: 9bb), aus Positionen hinter dir auf 7,5bb.",
    legend4bet: "4-Bet",
    legendCond: "Leer = wird nie eröffnet",
    stat4bet: "4-Bet-Anteil",
    statContinue: "Continue-Anteil (von den Opens)",
    copy4bet: "4-Bet-Range kopieren",
    note3bet:
      "Die Statistik zeigt Anteile deiner Open-Range, nicht aller Hände. Der Value der 4-Bet liegt bei QQ+/AK (bei UTG-Opens bei AA-KK, QQ wird eher gecallt), dazu ein paar Bluffs wie A5s-A4s (bei SB-Opens mehr, auch offsuited Broadways wie AJo und KQo). Das Gerüst der Call-Range sind Paare und suited Broadways; ohne Position ist sie enger als beim selben Opener mit Position. Connectors callen bei UTG-Opens selten (etwas T9s, gegen eine 3-Bet vom BTN auch ein wenig 98s); von den anderen Positionen sind mehr davon im Call dabei.",
    squeezeNote:
      "Ein Squeeze ist eine 3-Bet, wenn schon ein Opener und ein Caller im Pot sind (hier etwa " +
      "11–12bb). Der Caller macht die Gesamtverteidigung enger als im Heads-up und schiebt die " +
      "3-Bet Richtung Value. Overcalls bevorzugen suited Hände und Connectors, die multiway die " +
      "Nuts treffen können.",
    how3bet2:
      "Füllen Rot und Grün die Zelle nicht ganz, wird der Rest gefoldet. Zellen mit beiden Farben " +
      "mischen 4-Bet und Call. Hände außerhalb der Open-Range geraten nie in diesen Spot und " +
      "bleiben deshalb leer.",
    intro: "Open-Ranges nach Position (RFI) – mit welchen Händen solltest du eröffnen, wenn vor dir alle folden? Basis: 6-max Cashgame, 100bb, Open auf 2,5bb. Teilweise gefüllte Zellen zeigen Grenzhände, bei denen die öffentlichen Quellen uneinig sind (Füllhöhe = Anteil der Quellen, die zum Open raten).",
    provenanceNote: "Konsens öffentlicher Quellen + interne Ableitungen; keine Berechnung durch einen Solver. Quellen unten unter „Wie ist diese Tabelle entstanden?“.",
    introDefend:
      "Wie du reagierst, wenn vor dir jemand öffnet – die häufigsten Konstellationen. Rot ist " +
      "3-Bet, Grün ist Call, und die Gesamthöhe des Balkens ist deine Verteidigungsfrequenz. " +
      "6-max Cashgame, 100bb, Open auf 2,5bb (3bb bei Opens der SB).",
    legendOpen: "Open (100%)",
    legendMixed: "Grenzhände (Füllhöhe = Anteil der Quellen, die zum Open raten)",
    legendFold: "Fold",
    legend3bet: "3-Bet",
    legendCall: "Call",
    legendMixedDefend: "Füllhöhe = Frequenz (geteilte Zellen sind gemischt)",
    stat3bet: "3-Bet-Anteil",
    statCall: "Call-Anteil",
    statTotal: "Gesamtverteidigung",
    copy3bet: "3-Bet-Range kopieren",
    copyCall: "Call-Range kopieren",
    sbNote:
      "In der SB spielst du gegen ein BTN-Open praktisch nur 3-Bet oder Fold – du bist ohne " +
      "Position und die BB ist noch nicht durch, ein Call vereint also beide Nachteile.",
    ipNote:
      "Auch mit Position ist die Open-Range aus früher Position stark, und ein Call setzt " +
      "dich dem Squeeze der Blinds aus, die noch nicht durch sind. Deshalb ist die Verteidigung in " +
      "Position eng und dreht sich um die 3-Bet; Calls bleiben vor allem Paaren und den besten " +
      "suited Händen vorbehalten.",
    statPercent: "Open-Anteil",
    statCombos: "Open-Combos",
    statHands: "Hände, die du eröffnest",
    statMixed: "Grenzhände",
    copy: "Range-Text kopieren",
    copied: "✓ Kopiert",
    sendOop: "① An OOP-Range senden",
    sendIp: "② An IP-Range senden",
    howTitle: "So liest du das",
    how1:
      "Die Diagonale von links oben nach rechts unten sind die Paare; darüber (rechts) steht suited, darunter (links) offsuit.",
    how2: "Teilweise gefüllte Zellen zeigen Grenzhände, bei denen die Quellen uneinig sind, ob du eröffnen solltest. Die Füllhöhe zeigt den Anteil der Quellen, die zum Open raten; sie ist keine Vorgabe dafür, wie oft du eröffnen sollst, und kein Ergebnis einer Strategieberechnung durch einen Solver.",
    how3:
      "Die Buttons [① An OOP-Range senden] / [② An IP-Range senden] laden diese Range in den Editor des eigenen Spots – versuche dich selbst am Postflop-Spiel.",
    howDefend2:
      "Füllen Rot und Grün die Zelle nicht ganz, wird der Rest gefoldet. Zellen mit beiden Farben mischen 3-Bet und Call in diesem Verhältnis.",
    howDefend3:
      "Füge eine kopierte Range in die Range-Felder des eigenen Spots (① / ②) ein, um mit dieser Verteidigungs-Range den Postflop selbst zu rechnen.",
    sourceTitle: "Wie ist diese Tabelle entstanden?",
    sourceBody: "Wir haben mehrere frei veröffentlichte GTO-Materialien Hand für Hand abgeglichen und daraus eine Konsens-Range gebaut; Grenzhände, bei denen die Quellen auseinandergehen, sind mit dem Anteil der Quellen, die zum Open raten (75/50/25%), markiert. BTN und SB wurden zusätzlich mit den solvergeprüften Ranges abgeglichen, die die Lernspots dieser App verwenden.",
    sourceList:
      "Abgeglichene öffentliche Quellen: nlh.poker · Preflop Wizard · HoldemPro · " +
      "The Felt (about-poker.com) · BeyondGTO · ThinkGTO (gelöste BB-vs-SB-Frequenzen) · " +
      "GTO Gecko · RiverOdds (Anker für Verteidigungsfrequenzen) · GTO-Wizard-Blog · FreeBetRange " +
      "(IP-Verteidigung und Squeeze-Prinzipien) · 888poker · Run It Once (Frequenzen vs 3-Bet) + " +
      "unsere eigenen Lern-Ranges (Stand August 2026)",
    phase2: "Weitere Konstellationen und Szenarien kommen nach und nach dazu.",
  },
  // ⚠ 3bet·4bet·5bet·c-bet·GTO·SPR·squeeze는 «영어 그대로» 둔다 — 본체 브리프 §1C의
  // 「강제 영어」 목록이다(「三次加注」는 존재해도 아무도 안 읽는다). 반대로 동작어
  // (开池·跟注·弃牌·加注)와 스트리트(翻牌·转牌·河牌)는 중국어가 표준이다(§1A·§1B).
  // ⚠ 숫자는 영어와 같은 표기다 — 2.5bb·10~11bb의 «.»를 «,»로 바꾸지 말 것 (§3)
  zh: {
    modeRfi: "开池（RFI）",
    modeDefend: "vs 开池（防守）",
    mode3bet: "vs 3bet（开池之后）",
    mode4bet: "vs 4bet（3bet 之后）",
    intro4bet:
      "你 3bet 之后被 4bet 该怎么办——红色是 5bet（全下），绿色是跟注，其余弃牌。这里的频率是在“假设你 3bet 了”的前提下算的，所以你根本不会 3bet 的手牌是空白的。基准：6 人桌现金局 100bb。4bet 尺寸：BB 3bet 11bb → 24bb；SB 3bet 10bb → 22bb；后面位置（CO、BTN）3bet 7.5bb → 19bb；BB 对 SB 开池 3bet 9bb → 22bb。",
    legend5bet: "5bet（all-in）",
    legendCond4bet: "空白 = 这里本来就不 3bet",
    stat5bet: "5bet 比例",
    statContinue4bet: "继续比例（占 3bet 范围）",
    copy5bet: "复制 5bet 范围",
    note4bet:
      "统计是“占你 3bet 范围”的比例。100bb 深度下，5bet 实际上只有全下这一种——价值牌以 AA、KK 为主（偶尔只跟注做陷阱）；面对混有诈唬的 BTN、SB 4bet，QQ 和 AK 也会混着 5bet，但面对较窄的 CO、HJ、UTG 4bet 就跟注（面对 UTG 4bet 连 KK 也跟注）。跟注看的不是底池赔率，而是权益实现（equity realization）：有位置的一方（BTN、CO 3bet 时）会把跟注放宽到 TT、AJs 这类中等手牌（面对 UTG 4bet 只到 JJ、TT），而 BB 对 SB 面对诈唬较多的 SB 4bet 会进一步放宽到 99-66、ATs、KQs、AJo-ATo；没有位置的 BB 3bet 面对较窄的 CO、HJ、UTG 4bet 则收窄到以 QQ、JJ、AK 为主（面对混有诈唬的 BTN 4bet 则放宽到 TT-77、AJs-ATs、AQo）。但也别全弃——对手的 4bet 范围里混着 A5s、A4s 这类诈唬。",
    how4bet2:
      "红色加绿色没把格子填满，剩下的那部分就是弃牌。两种颜色同时出现，表示按这个比例混着 5bet 和跟注。" +
      "不在 3bet 范围里的手牌，压根碰不到这个局面，所以留空。",
    intro3bet:
      "你开池加注之后被 3bet 该怎么办——红色是 4bet，绿色是跟注，其余弃牌。这里的频率是在“假设你开池了”的前提下算的，所以你根本不会开池的手牌是空白的。基准：6 人桌现金局 100bb，开池 2.5bb（SB 开池按 3bb），BB 3bet 11bb、SB 3bet 10bb（BB 对 SB 开池为 9bb），你后面的位置 3bet 7.5bb。",
    legend4bet: "4bet",
    legendCond: "空白 = 这里本来就不开池",
    stat4bet: "4bet 比例",
    statContinue: "继续比例（占开池范围）",
    copy4bet: "复制 4bet 范围",
    note3bet:
      "统计是“占你开池范围”的比例，不是占全部手牌。4bet 的价值牌以 QQ+、AK 为主（UTG 开池时以 AA、KK 为主，QQ 多半跟注），再掺一点 A5s、A4s 这样的诈唬（SB 开池时诈唬更多，还包括 AJo、KQo 这类非同花大牌）。跟注以对子、同花大牌为骨架；没有位置时，比同一开池位置有位置时更窄。UTG 开池时连牌跟注很少（部分 T9s，面对 BTN 3bet 时再加少量 98s）；其他位置开池时会掺更多连牌跟注。",
    squeezeNote:
      "挤压（squeeze）指的是前面已经有人开池、又有人跟注时的 3bet（这里大约 11~12bb）。" +
      "有跟注者在，总的防守范围会比单挑时更窄，3bet 也更偏价值。跟着一起跟注（overcall）" +
      "时，优先选多人底池里能做出坚果牌的同花手牌和连张。",
    how3bet2:
      "红色加绿色没把格子填满，剩下的那部分就是弃牌。两种颜色同时出现，表示按这个比例混着 4bet 和跟注。" +
      "不在开池范围里的手牌，压根碰不到这个局面，所以留空。",
    intro: "按位置分的开池范围（RFI）——前面的人全都弃牌时，你该拿哪些牌加注？基准是 6 人桌现金局 100bb、开池 2.5bb。格子部分填充表示公开资料对是否开池有分歧的边缘手牌（填充高度 = 支持开池的资料占比）。",
    provenanceNote: "公开资料共识 + 内部推导，并非求解器计算结果。出处见下方“这张表是怎么做出来的？”。",
    introDefend:
      "别人先开池加注时你该怎么应对——这里列的是最常遇到的几种组合。" +
      "红色是 3bet，绿色是跟注，两色叠起来的高度就是你的防守频率。" +
      "基准：6 人桌现金局 100bb，开池 2.5bb（SB 开池按 3bb）。",
    legendOpen: "开池（100%）",
    legendMixed: "边缘手牌（填充高度 = 支持开池的资料占比）",
    legendFold: "弃牌",
    legend3bet: "3bet",
    legendCall: "跟注",
    legendMixedDefend: "填充高度 = 频率（双色格按该比例混合）",
    stat3bet: "3bet 比例",
    statCall: "跟注比例",
    statTotal: "总防守",
    copy3bet: "复制 3bet 范围",
    copyCall: "复制跟注范围",
    sbNote:
      "在 SB 面对 BTN 开池时，你基本上只有“3bet 或弃牌”两条路——你没有位置，" +
      "身后 BB 还没说话，跟注等于同时背上这两个坏处。",
    ipNote:
      "就算你有位置，前位（EP）开池的范围也很强；而且你一跟注，身后还没行动的盲位玩家就可能挤压你。" +
      "所以有位置时的防守反而是窄的，以 3bet 为主，跟注只留给对子和最强的同花手牌。",
    statPercent: "开池比例",
    statCombos: "开池组合数",
    statHands: "开池手牌数",
    statMixed: "边缘手牌",
    // ⚠ 이 문구는 EquityPage.rangeNote가 «글자 그대로» 인용한다 — 고치면 그쪽도 같이 고칠 것
    copy: "复制范围文本",
    copied: "✓ 已复制",
    sendOop: "① 发送到 OOP 范围",
    sendIp: "② 发送到 IP 范围",
    howTitle: "怎么看",
    how1: "左上到右下的那条对角线是口袋对子；对角线上方（右边）是同花（s），下方（左边）是非同花（o）。",
    how2: "部分填充的格子表示各份资料对是否开池有分歧的边缘手牌。填充高度表示支持开池的资料占比，并非求解器的计算结果。",
    how3:
      "点[① 发送到 OOP 范围]/[② 发送到 IP 范围]，这个范围就会填进自定义牌局的范围输入框——" +
      "翻牌之后的打法你可以自己算算看。",
    howDefend2:
      "红色加绿色没把格子填满，剩下的那部分就是弃牌。两种颜色同时出现的格子，" +
      "表示按该比例混着 3bet 和跟注。",
    howDefend3:
      "把复制好的范围文本粘进自定义牌局的 ①/② 范围输入框，就能用这套防守范围自己算翻牌之后的打法。",
    sourceTitle: "这张表是怎么做出来的？",
    sourceBody: "我们把多份公开免费的 GTO 资料逐手对照，做出一份“共识范围”；各家判断不一致的边缘牌，则按支持开池的资料占比（75/50/25%）标注。BTN 和 SB 还多做了一步：拿本应用教学案例用的范围（经求解器验证）又对照了一遍。",
    sourceList:
      "交叉验证用到的公开资料：nlh.poker · Preflop Wizard · HoldemPro · " +
      "The Felt（about-poker.com）· BeyondGTO · ThinkGTO（BB vs SB 的实测频率）· " +
      "GTO Gecko · RiverOdds（防守频率的锚点）· GTO Wizard 博客 · FreeBetRange" +
      "（有位置防守与挤压原则）· 888poker · Run It Once（vs 3bet 频率）+ " +
      "我们自己的教学范围（2026 年 8 月整理）",
    phase2: "防守组合和更多场景会陆续补上。",
  },
  // ⚠ 번체 용어는 본체 브리프 translation-terms-zh-hant.md가 정답지다:
  //   equity realization→勝率實現(번체 포스팅 4회, 權益實現 0회 ─ 간체의 「权益实现 EqR」과 다르다) ·
  //   fold→蓋牌 · offsuit→不同花(§7-C Natural8) · EP→早期位 · nuts→堅果 · cash game→現金桌 ·
  //   blog→部落格 · text→文字 · send→傳送 · copy→複製
  "zh-hant": {
    modeRfi: "開池（RFI）",
    modeDefend: "vs 開池（防守）",
    mode3bet: "vs 3bet（開池之後）",
    mode4bet: "vs 4bet（3bet 之後）",
    intro4bet:
      "你 3bet 之後被 4bet 該怎麼辦——紅色是 5bet（全下），綠色是跟注，其餘蓋牌。這裡的頻率是在「假設你 3bet 了」的前提下算的，所以你根本不會 3bet 的手牌是空白的。基準：6 人現金桌 100bb。4bet 尺寸：BB 3bet 11bb → 24bb；SB 3bet 10bb → 22bb；後面位置（CO、BTN）3bet 7.5bb → 19bb；BB 對 SB 開池 3bet 9bb → 22bb。",
    legend5bet: "5bet（all-in）",
    legendCond4bet: "空白 = 這裡本來就不 3bet",
    stat5bet: "5bet 比例",
    statContinue4bet: "繼續比例（佔 3bet 範圍）",
    copy5bet: "複製 5bet 範圍",
    note4bet:
      "統計是「佔你 3bet 範圍」的比例。100bb 深度下，5bet 實際上只有全下這一種——價值牌以 AA、KK 為主（偶爾只跟注做陷阱）；面對混有詐唬的 BTN、SB 4bet，QQ 和 AK 也會混著 5bet，但面對較窄的 CO、HJ、UTG 4bet 就跟注（面對 UTG 4bet 連 KK 也跟注）。跟注看的不是底池賠率，而是勝率實現（equity realization）：有位置的一方（BTN、CO 3bet 時）會把跟注放寬到 TT、AJs 這類中等手牌（面對 UTG 4bet 只到 JJ、TT），而 BB 對 SB 面對詐唬較多的 SB 4bet 會進一步放寬到 99-66、ATs、KQs、AJo-ATo；沒有位置的 BB 3bet 面對較窄的 CO、HJ、UTG 4bet 則收窄到以 QQ、JJ、AK 為主（面對混有詐唬的 BTN 4bet 則放寬到 TT-77、AJs-ATs、AQo）。但也別全蓋——對手的 4bet 範圍裡混著 A5s、A4s 這類詐唬。",
    how4bet2:
      "紅色加綠色沒把格子填滿，剩下的那部分就是蓋牌。兩種顏色同時出現，表示按這個比例混著 5bet 和跟注。" +
      "不在 3bet 範圍裡的手牌，根本碰不到這個局面，所以留空。",
    intro3bet:
      "你開池加注之後被 3bet 該怎麼辦——紅色是 4bet，綠色是跟注，其餘蓋牌。這裡的頻率是在「假設你開池了」的前提下算的，所以你根本不會開池的手牌是空白的。基準：6 人現金桌 100bb，開池 2.5bb（SB 開池按 3bb），BB 3bet 11bb、SB 3bet 10bb（BB 對 SB 開池為 9bb），你後面的位置 3bet 7.5bb。",
    legend4bet: "4bet",
    legendCond: "空白 = 這裡本來就不開池",
    stat4bet: "4bet 比例",
    statContinue: "繼續比例（佔開池範圍）",
    copy4bet: "複製 4bet 範圍",
    note3bet:
      "統計是「佔你開池範圍」的比例，不是佔全部手牌。4bet 的價值牌以 QQ+、AK 為主（UTG 開池時以 AA、KK 為主，QQ 多半跟注），再摻一點 A5s、A4s 這樣的詐唬（SB 開池時詐唬更多，還包括 AJo、KQo 這類不同花百老匯）。跟注以對子、同花百老匯為骨架；沒有位置時，比同一開池位置有位置時更窄。UTG 開池時連張跟注很少（部分 T9s，面對 BTN 3bet 時再加少量 98s）；其他位置開池時會摻更多連張跟注。",
    squeezeNote:
      "擠壓（squeeze）指的是前面已經有人開池，又有人跟注時的 3bet（這裡大約 11～12bb）。" +
      "有跟注者在，總的防守範圍會比單挑時更窄，3bet 也更偏價值。跟著一起跟注（overcall）" +
      "時，優先選多人底池裡能做出堅果的同花手牌和連張。",
    how3bet2:
      "紅色加綠色沒把格子填滿，剩下的那部分就是蓋牌。兩種顏色同時出現，表示按這個比例混著 4bet 和跟注。" +
      "不在開池範圍裡的手牌，根本碰不到這個局面，所以留空。",
    intro: "按位置分的開池範圍（RFI）——前面的人全都蓋牌時，你該拿哪些牌加注？基準：6 人現金桌 100bb，開池 2.5bb。格子部分填充表示公開資料對是否開池有分歧的邊緣手牌（填充高度 = 支持開池的資料占比）。",
    provenanceNote: "公開資料共識 + 內部推導，並非解算器計算結果。出處見下方「這張表是怎麼做出來的？」。",
    introDefend:
      "別人先開池加注時你該怎麼應對——這裡列的是最常遇到的幾種組合。" +
      "紅色是 3bet，綠色是跟注，兩色疊起來的高度就是你的防守頻率。" +
      "基準：6 人現金桌 100bb，開池 2.5bb（SB 開池按 3bb）。",
    legendOpen: "開池（100%）",
    legendMixed: "邊緣手牌（填充高度 = 支持開池的資料占比）",
    legendFold: "蓋牌",
    legend3bet: "3bet",
    legendCall: "跟注",
    legendMixedDefend: "填充高度 = 頻率（雙色格按該比例混合）",
    stat3bet: "3bet 比例",
    statCall: "跟注比例",
    statTotal: "總防守",
    copy3bet: "複製 3bet 範圍",
    copyCall: "複製跟注範圍",
    sbNote:
      "在 SB 面對 BTN 開池時，你基本上只有「3bet 或蓋牌」兩條路——你沒有位置，" +
      "身後 BB 還沒說話，跟注等於同時背上這兩個壞處。",
    ipNote:
      "就算你有位置，早期位（EP）開池的範圍也很強；而且你一跟注，身後還沒行動的盲位玩家就可能擠壓你。" +
      "所以有位置時的防守反而是窄的，以 3bet 為主，跟注只留給對子和最強的同花手牌。",
    statPercent: "開池比例",
    statCombos: "開池組合數",
    statHands: "開池手牌數",
    statMixed: "邊緣手牌",
    // ⚠ 이 문구는 EquityPage.rangeNote가 «글자 그대로» 인용한다 — 고치면 그쪽도 같이 고칠 것
    copy: "複製範圍文字",
    copied: "✓ 已複製",
    sendOop: "① 填入 OOP 範圍",
    sendIp: "② 填入 IP 範圍",
    howTitle: "怎麼看",
    how1: "左上到右下的那條對角線是口袋對；對角線上方（右邊）是同花（s），下方（左邊）是不同花（o）。",
    how2: "部分填充的格子表示各份資料對是否開池有分歧的邊緣手牌。填充高度表示支持開池的資料占比，並非解算器的計算結果。",
    how3:
      "按下[① 填入 OOP 範圍]/[② 填入 IP 範圍]，這個範圍就會填進自訂牌局的範圍輸入框——" +
      "翻牌之後的打法你可以自己算算看。",
    howDefend2:
      "紅色加綠色沒把格子填滿，剩下的那部分就是蓋牌。兩種顏色同時出現的格子，" +
      "表示按該比例混著 3bet 和跟注。",
    howDefend3:
      "把複製好的範圍文字貼進自訂牌局的 ①/② 範圍輸入框，就能用這套防守範圍自己算翻牌之後的打法。",
    sourceTitle: "這張表是怎麼做出來的？",
    sourceBody: "我們把多份公開免費的 GTO 資料逐手對照，做出一份「共識範圍」；各家判斷不一致的邊緣牌，則按支持開池的資料占比（75/50/25%）標示。BTN 和 SB 還多做了一步：又和本應用程式教學案例所用的範圍（經解算器驗證）對照了一遍。",
    sourceList:
      "交叉驗證用到的公開資料：nlh.poker · Preflop Wizard · HoldemPro · " +
      "The Felt（about-poker.com）· BeyondGTO · ThinkGTO（BB vs SB 的實測頻率）· " +
      "GTO Gecko · RiverOdds（防守頻率的錨點）· GTO Wizard 部落格 · FreeBetRange" +
      "（有位置防守與擠壓原則）· 888poker · Run It Once（vs 3bet 頻率）+ " +
      "我們自己的教學範圍（2026 年 8 月整理）",
    phase2: "防守組合和更多場景會陸續補上。",
  },
  fr: {
    modeRfi: "Open (RFI)",
    modeDefend: "vs open (défense)",
    mode3bet: "vs 3-bet (après ton open)",
    mode4bet: "vs 4-bet (après ton 3-bet)",
    // ⚠ 산문의 소수·%는 프랑스식 — 2,5bb · «N %» (U+202F). §13 값 자체는 불변
    intro4bet:
      "Comment réagir quand ton 3-bet se fait 4-bet — rouge = 5-bet (tapis), vert = call, tout le reste est un fold. Les fréquences sont conditionnées au fait d'avoir 3-bet, donc les mains que tu ne 3-bet jamais restent vides. Cash game 6-max, 100bb. Tailles de 4-bet : BB 3-bet à 11bb → 24bb · SB 3-bet à 10bb → 22bb · positions suivantes (CO·BTN) 3-bet à 7,5bb → 19bb · BB contre un open de la SB 3-bet à 9bb → 22bb.",
    legend5bet: "5-bet (tapis)",
    legendCond4bet: "Vide = jamais 3-bet au départ",
    stat5bet: "% de 5-bet",
    statContinue4bet: "% de continuation (des 3-bets)",
    copy5bet: "Copier la range de 5-bet",
    note4bet:
      "Les stats sont des parts de ta range de 3-bet. À 100bb, le 5-bet est en pratique un tapis — la value se concentre sur AA·KK (avec parfois un call pour piéger) ; QQ·AK ne mixent le 5-bet que contre les 4-bets de BTN·SB, chargés en bluffs, et callent contre les 4-bets serrés de CO·HJ·UTG (contre un 4-bet d'UTG, même KK se contente de call). Les calls se justifient par la capacité à concrétiser son equity, pas par la cote du pot : en position (3-bet de BTN·CO), on élargit les calls jusqu'à des mains moyennes comme TT·AJs (contre un 4-bet d'UTG, seulement JJ·TT), et en BB vs SB, face au 4-bet de la SB chargé en bluffs, on élargit encore jusqu'à 99-66·ATs·KQs·AJo-ATo ; la BB, qui 3-bet hors de position, s'en tient à QQ·JJ·AK contre les 4-bets serrés de CO·HJ·UTG (contre le 4-bet de BTN, chargé en bluffs, elle descend jusqu'à TT-77·AJs-ATs·AQo). Mais ne fold pas tout : la range de 4-bet adverse mélange aussi des bluffs comme A5s-A4s.",
    how4bet2:
      "Si le rouge + le vert ne remplissent pas la case, le reste est foldé. Les cases " +
      "bicolores mixent 5-bet et call. Les mains hors de la range de 3-bet ne rencontrent " +
      "jamais ce spot, donc elles restent vides.",
    intro3bet:
      "Comment réagir quand ton open se fait 3-bet — rouge = 4-bet, vert = call, tout le reste est un fold. Les fréquences sont conditionnées au fait d'avoir ouvert, donc les mains que tu n'ouvres jamais restent vides. Cash game 6-max, 100bb, open 2,5bb (3bb pour un open de SB) ; 3-bet de 11bb depuis la BB et de 10bb depuis la SB (9bb pour la BB contre un open de la SB) et de 7,5bb depuis les positions après toi.",
    legend4bet: "4-bet",
    legendCond: "Vide = jamais ouvert au départ",
    stat4bet: "% de 4-bet",
    statContinue: "% de continuation (des opens)",
    copy4bet: "Copier la range de 4-bet",
    note3bet:
      "Les stats sont des parts de ta range d'open, pas de toutes les mains. La value du 4-bet se concentre sur QQ+/AK (en open UTG, sur AA-KK, QQ partant surtout en call), avec quelques bluffs comme A5s-A4s (davantage en open SB, y compris des broadways offsuit comme AJo et KQo). La range de call repose sur les paires et les broadways suited ; sans position, elle est plus serrée que celle du même ouvreur avec position. Les connecteurs callent peu quand UTG ouvre (une partie des T9s, plus un peu de 98s face à un 3-bet du BTN) ; depuis les autres positions, ils se mêlent davantage aux calls.",
    squeezeNote:
      "Un squeeze est un 3-bet quand il y a déjà un ouvreur et un caller dans le coup " +
      "(environ 11-12bb ici). Le caller rend la défense totale plus serrée qu'en heads-up " +
      "et pousse le 3-bet vers la value. L'overcall (payer après qu'un joueur a déjà payé " +
      "l'open) favorise les mains suited et connectées qui peuvent faire les nuts en multiway.",
    how3bet2:
      "Si le rouge + le vert ne remplissent pas la case, le reste est foldé. Les cases " +
      "bicolores mixent 4-bet et call. Les mains hors de la range d'open ne rencontrent " +
      "jamais ce spot, donc elles restent vides.",
    intro: "Les ranges d'open par position (RFI) — quelles mains relancer quand tout le monde a foldé avant toi ? Base : cash game 6-max, 100bb, open 2,5bb. Les cases partiellement remplies indiquent des mains limites sur lesquelles les sources publiques divergent (hauteur = part des sources favorables à l'open).",
    provenanceNote: "Consensus de sources publiques + déductions internes — pas un résultat calculé par un solver. Sources ci-dessous : « Comment ce chart a-t-il été construit ? ».",
    introDefend:
      "Comment réagir quand quelqu'un ouvre avant toi — les configurations les plus " +
      "courantes. Rouge = 3-bet, vert = call, et la hauteur empilée est ta fréquence totale " +
      "de défense. Cash game 6-max, 100bb, open 2,5bb (3bb pour un open de SB).",
    legendOpen: "Open (100 %)",
    legendMixed: "Mains limites (hauteur = part des sources favorables à l'open)",
    legendFold: "Fold",
    legend3bet: "3-bet",
    legendCall: "Call",
    legendMixedDefend: "Hauteur = fréquence (cases bicolores = mix)",
    stat3bet: "% de 3-bet",
    statCall: "% de call",
    statTotal: "Défense totale",
    copy3bet: "Copier la range de 3-bet",
    copyCall: "Copier la range de call",
    sbNote:
      "En SB, face à un open du BTN, c'est en gros 3-bet ou fold — tu es hors de position " +
      "avec la BB encore à parler, donc caller te fait cumuler les deux désavantages.",
    ipNote:
      "Même avec la position, une range d'open en early (premières positions) est forte, et caller risque un squeeze " +
      "des blindes encore à parler. La défense en position est donc une range étroite, " +
      "centrée sur le 3-bet, avec des calls surtout limités aux paires et aux meilleures mains suited.",
    statPercent: "% d'open",
    statCombos: "Combos ouverts",
    statHands: "Mains ouvertes",
    statMixed: "Mains limites",
    // ⚠ EquityPage.rangeNote가 이 버튼 이름을 «글자까지» 그대로 인용한다
    copy: "Copier la range en texte",
    copied: "✓ Copié",
    // «Range OOP / Range IP» = 사이드바 ①·②와 같은 글자
    sendOop: "① Envoyer vers Range OOP",
    sendIp: "② Envoyer vers Range IP",
    howTitle: "Comment lire ce chart",
    how1: "La diagonale, du coin en haut à gauche au coin en bas à droite, ce sont les paires ; au-dessus de la diagonale, le suited ; en dessous, l'offsuit.",
    how2: "Les cases partiellement remplies indiquent des mains limites pour lesquelles les sources divergent sur le choix d'ouvrir ou non. La hauteur représente la part des sources favorables à l'open, pas une consigne sur le nombre de fois où ouvrir ni le résultat d'un calcul de stratégie par un solver.",
    how3: "Les boutons [Envoyer vers Range] chargent cette range dans l'éditeur du spot personnalisé — essaie de calculer toi-même le jeu postflop.",
    howDefend2:
      "Si le rouge + le vert ne remplissent pas toute la case, le reste est foldé. Les cases bicolores mixent 3-bet et call à ces ratios.",
    howDefend3:
      "Colle une range copiée dans les champs de range du spot personnalisé (① / ②) pour calculer toi-même le jeu postflop avec cette range de défense.",
    sourceTitle: "Comment ce chart a-t-il été construit ?",
    sourceBody: "Nous avons recoupé main par main plusieurs ressources GTO publiées librement pour construire une range de consensus, en indiquant, pour les mains limites où les sources divergent, la part des sources favorables à l'open (75/50/25 %). BTN et SB ont aussi été comparés aux ranges vérifiées au solver des Spots d'étude de cette app.",
    // ⚠ 날짜도 언어다 — fr는 MM/YYYY (브리프 §표기 JJ/MM/AAAA와 같은 결)
    sourceList:
      "Sources publiques recoupées : nlh.poker · Preflop Wizard · HoldemPro · " +
      "The Felt (about-poker.com) · BeyondGTO · ThinkGTO (fréquences résolues BB vs SB) · " +
      "GTO Gecko · RiverOdds (ancres de défense) · blog GTO Wizard · FreeBetRange " +
      "(défense IP & principes de squeeze) · 888poker · Run It Once (fréquences vs 3-bet) " +
      "+ nos propres ranges des Spots d'étude (collecte 08/2026)",
    phase2: "D'autres configurations et scénarios arriveront au fur et à mesure.",
  },
  // 인도네시아어 — 문체는 Anda체(본체 브리프 확정). range·board·open·defend·call·fold·3-bet은
  // 본체 id 코퍼스가 영어 그대로 쓴다(리서치 §2). 접두사+영어 동사는 하이픈(«di-3-bet» — 코퍼스 실사용).
  // ⚠ 모드 라벨은 모바일 390px 폭 제약이 있다(preflop-verify) — fr보다 짧게 잡았다.
  id: {
    modeRfi: "Open (RFI)",
    modeDefend: "vs open (defend)",
    mode3bet: "vs 3-bet (setelah open)",
    mode4bet: "vs 4-bet (setelah 3-bet)",
    // 산문의 소수는 인니식 2,5bb — § 13 값 자체는 불변. % 앞 공백 없음
    intro4bet:
      "Cara merespons saat 3-bet Anda di-4-bet — merah = 5-bet (all-in), hijau = call, sisanya fold. Frekuensinya dihitung hanya dari hand yang memang Anda 3-bet, jadi hand yang tidak pernah Anda 3-bet dibiarkan kosong. Cash game 6-max, 100bb. Ukuran 4-bet: BB 3-bet 11bb → 24bb · SB 3-bet 10bb → 22bb · posisi setelahnya (CO·BTN) 3-bet 7,5bb → 19bb · BB melawan open SB 3-bet 9bb → 22bb.",
    legend5bet: "5-bet (all-in)",
    legendCond4bet: "Kosong = tidak pernah 3-bet sejak awal",
    stat5bet: "% 5-bet",
    statContinue4bet: "% lanjut (dari 3-bet)",
    copy5bet: "Salin range 5-bet",
    note4bet:
      "Statistiknya adalah bagian dari range 3-bet Anda. Di 100bb, 5-bet praktis berarti all-in — value terpusat di AA·KK (sesekali call untuk menjebak); QQ·AK mencampur 5-bet hanya melawan 4-bet BTN·SB yang banyak bluff-nya, dan call melawan 4-bet CO·HJ·UTG yang sempit (melawan 4-bet UTG, KK pun call). Call dibenarkan oleh kemampuan merealisasikan equity, bukan oleh pot odds: in position (saat BTN·CO yang 3-bet) call melebar sampai hand menengah seperti TT·AJs (melawan 4-bet UTG hanya JJ·TT), dan BB vs SB, menghadapi 4-bet SB yang banyak bluff-nya, melebar lagi sampai 99-66·ATs·KQs·AJo-ATo; BB yang 3-bet out of position tetap di sekitar QQ·JJ·AK melawan 4-bet CO·HJ·UTG yang sempit (melawan 4-bet BTN yang banyak bluff-nya, sampai TT-77·AJs-ATs·AQo). Tetapi jangan fold semuanya: range 4-bet lawan juga berisi bluff seperti A5s-A4s.",
    how4bet2:
      "Jika merah + hijau tidak memenuhi kotak, sisanya di-fold. Kotak dua warna mencampur " +
      "5-bet dan call. Hand di luar range 3-bet tidak pernah sampai ke spot ini, jadi tetap kosong.",
    intro3bet:
      "Cara merespons saat open Anda di-3-bet — merah = 4-bet, hijau = call, sisanya fold. Frekuensinya dihitung hanya dari hand yang memang Anda open, jadi hand yang tidak pernah Anda open dibiarkan kosong. Cash game 6-max, 100bb, open 2,5bb (3bb untuk open dari SB), 3-bet 11bb dari BB dan 10bb dari SB (BB melawan open SB: 9bb) dan 7,5bb dari posisi setelah Anda.",
    legend4bet: "4-bet",
    legendCond: "Kosong = tidak pernah open sejak awal",
    stat4bet: "% 4-bet",
    statContinue: "% lanjut (dari open)",
    copy4bet: "Salin range 4-bet",
    note3bet:
      "Statistiknya adalah bagian dari range open Anda, bukan dari semua hand. Value 4-bet terpusat di QQ+/AK (untuk open UTG, di AA-KK, sedangkan QQ lebih banyak call), ditambah beberapa bluff seperti A5s-A4s (lebih banyak untuk open SB, termasuk broadway offsuit seperti AJo dan KQo). Range call bertumpu pada pair dan broadway suited; tanpa posisi, range call lebih sempit daripada milik opener yang sama saat punya posisi. Connector jarang call saat UTG open (sebagian T9s, ditambah sedikit 98s melawan 3-bet BTN); dari posisi lain, lebih banyak connector ikut dalam call.",
    squeezeNote:
      "Squeeze adalah 3-bet saat sudah ada yang open dan ada yang call (sekitar 11-12bb di sini). " +
      "Adanya caller membuat total defend lebih ketat daripada heads-up dan mendorong 3-bet ke " +
      "arah value. Overcall (call setelah pemain lain sudah call open) lebih cocok untuk hand " +
      "suited dan connected yang bisa jadi nuts di pot multiway.",
    how3bet2:
      "Jika merah + hijau tidak memenuhi kotak, sisanya di-fold. Kotak dua warna mencampur " +
      "4-bet dan call. Hand di luar range open tidak pernah sampai ke spot ini, jadi tetap kosong.",
    intro: "Range open per posisi (RFI) — hand mana yang di-raise saat semua orang sudah fold sebelum Anda? Asumsi: cash game 6-max, 100bb, open 2,5bb. Kotak yang terisi sebagian menandai hand marginal yang keputusan open-nya berbeda antarsumber publik (tinggi isian = porsi sumber yang mendukung open).",
    provenanceNote: "Konsensus sumber publik + derivasi internal — bukan hasil perhitungan solver. Lihat “Bagaimana chart ini dibuat?” di bawah.",
    introDefend:
      "Cara merespons saat ada yang open sebelum Anda — matchup yang paling umum. " +
      "Merah = 3-bet, hijau = call, dan tinggi isian kotak (merah + hijau) adalah total frekuensi defend Anda. " +
      "Cash game 6-max, 100bb, open 2,5bb (3bb untuk open dari SB).",
    legendOpen: "Open (100%)",
    legendMixed: "Hand marginal (tinggi = porsi sumber yang mendukung open)",
    legendFold: "Fold",
    legend3bet: "3-bet",
    legendCall: "Call",
    legendMixedDefend: "Tinggi = frekuensi (kotak dua warna = campuran)",
    stat3bet: "% 3-bet",
    statCall: "% call",
    statTotal: "Total defend",
    copy3bet: "Salin range 3-bet",
    copyCall: "Salin range call",
    sbNote:
      "Di SB, menghadapi open dari BTN, pilihannya praktis 3-bet atau fold — Anda out of position " +
      "dan BB masih belum bertindak, jadi call membuat Anda menanggung dua kerugian sekaligus.",
    ipNote:
      "Meski punya posisi, range open dari early position kuat, dan call berisiko kena squeeze " +
      "dari blind yang belum bertindak. Karena itu defend in position adalah range sempit yang " +
      "berpusat pada 3-bet, dengan call terbatas terutama pada pair dan hand suited terbaik.",
    statPercent: "% open",
    statCombos: "Combo di-open",
    statHands: "Hand di-open",
    statMixed: "Hand marginal",
    // ⚠ EquityPage.rangeNote가 이 버튼 이름을 «글자까지» 그대로 인용한다
    copy: "Salin teks range",
    copied: "✓ Tersalin",
    // «Range OOP / Range IP» = 사이드바 ①·②와 같은 글자
    sendOop: "① Kirim ke Range OOP",
    sendIp: "② Kirim ke Range IP",
    howTitle: "Cara membaca chart ini",
    how1: "Diagonal dari kiri atas ke kanan bawah adalah pair; di atas diagonal adalah suited; di bawahnya offsuit.",
    how2: "Kotak yang terisi sebagian menandai hand marginal yang keputusan open-nya berbeda antarsumber. Tinggi isian menunjukkan porsi sumber yang mendukung open, bukan hasil perhitungan solver.",
    how3: "Tombol [Kirim ke Range] memuat range ini ke editor Spot kustom — coba hitung sendiri permainan postflop-nya.",
    howDefend2:
      "Jika merah + hijau tidak memenuhi seluruh kotak, sisanya di-fold. Kotak dua warna mencampur 3-bet dan call dengan rasio tersebut.",
    howDefend3:
      "Tempel range yang disalin ke kolom range Spot kustom (① / ②) untuk menghitung sendiri permainan postflop dengan range defend ini.",
    sourceTitle: "Bagaimana chart ini dibuat?",
    sourceBody: "Kami membandingkan hand demi hand beberapa sumber GTO yang tersedia untuk umum untuk membangun range konsensus, lalu menandai hand marginal yang berbeda antarsumber dengan porsi sumber yang mendukung open (75/50/25%). BTN dan SB juga dibandingkan dengan range hasil verifikasi solver dari Spot belajar di aplikasi ini.",
    // 날짜도 언어다 — id는 MM/YYYY (브리프 §표기 DD/MM/YYYY와 같은 결)
    sourceList:
      "Sumber publik yang dibandingkan: nlh.poker · Preflop Wizard · HoldemPro · " +
      "The Felt (about-poker.com) · BeyondGTO · ThinkGTO (frekuensi solved BB vs SB) · " +
      "GTO Gecko · RiverOdds (acuan defend) · blog GTO Wizard · FreeBetRange " +
      "(defend IP & prinsip squeeze) · 888poker · Run It Once (frekuensi vs 3-bet) " +
      "+ range Spot belajar kami sendiri (dikumpulkan 08/2026)",
    phase2: "Matchup dan skenario lain akan ditambahkan secara bertahap.",
  },
  ms: {
    // ⚠ 모드 버튼 4개는 390px 폰에서 한 줄로 서야 한다 — id판보다 길게 쓰지 말 것
    modeRfi: "Open (RFI)",
    modeDefend: "vs open (defend)",
    mode3bet: "vs 3-bet (selepas open)",
    mode4bet: "vs 4-bet (selepas 3-bet)",
    // 산문의 소수는 영어식 2.5bb (리서치 §1-2). % 앞 공백 없음
    intro4bet:
      "Cara bertindak balas apabila 3-bet anda di-4-bet — merah = 5-bet (all-in), hijau = call, selebihnya fold. Kekerapannya dikira hanya daripada tangan yang memang anda 3-bet, jadi tangan yang tidak pernah anda 3-bet dibiarkan kosong. Cash game 6-max, 100bb. Saiz 4-bet: BB 3-bet 11bb → 24bb · SB 3-bet 10bb → 22bb · posisi selepasnya (CO·BTN) 3-bet 7.5bb → 19bb · BB menentang open SB 3-bet 9bb → 22bb.",
    legend5bet: "5-bet (all-in)",
    legendCond4bet: "Kosong = tidak pernah 3-bet dari awal",
    stat5bet: "% 5-bet",
    statContinue4bet: "% meneruskan (daripada 3-bet)",
    copy5bet: "Salin range 5-bet",
    note4bet:
      "Statistik ini ialah bahagian daripada range 3-bet anda. Pada 100bb, 5-bet pada dasarnya bermakna all-in — value tertumpu pada AA·KK (sekali-sekala call untuk memerangkap); QQ·AK mencampurkan 5-bet hanya menentang 4-bet BTN·SB yang banyak bluff, dan call menentang 4-bet CO·HJ·UTG yang sempit (menentang 4-bet UTG, KK pun call). Call ditentukan oleh keupayaan merealisasikan equity, bukan oleh pot odds: in position (apabila BTN·CO yang 3-bet) call diluaskan hingga tangan sederhana seperti TT·AJs (menentang 4-bet UTG hanya JJ·TT), dan BB vs SB, menentang 4-bet SB yang banyak bluff, diluaskan lagi hingga 99-66·ATs·KQs·AJo-ATo; BB yang 3-bet out of position kekal sekitar QQ·JJ·AK menentang 4-bet CO·HJ·UTG yang sempit (menentang 4-bet BTN yang banyak bluff, hingga TT-77·AJs-ATs·AQo). Tetapi jangan fold semuanya, kerana range 4-bet lawan turut mengandungi bluff seperti A5s-A4s.",
    how4bet2:
      "Jika merah + hijau tidak memenuhi kotak, selebihnya di-fold. Kotak dua warna mencampurkan " +
      "5-bet dengan call. Tangan di luar range 3-bet tidak pernah sampai ke spot ini, jadi ia kekal kosong.",
    intro3bet:
      "Cara bertindak balas apabila open anda di-3-bet — merah = 4-bet, hijau = call, selebihnya fold. Kekerapannya dikira hanya daripada tangan yang memang anda open, jadi tangan yang tidak pernah anda open dibiarkan kosong. Cash game 6-max, 100bb, open 2.5bb (3bb untuk open dari SB), 3-bet 11bb dari BB dan 10bb dari SB (BB menentang open SB: 9bb) dan 7.5bb dari posisi selepas anda.",
    legend4bet: "4-bet",
    legendCond: "Kosong = tidak pernah open dari awal",
    stat4bet: "% 4-bet",
    statContinue: "% meneruskan (daripada open)",
    copy4bet: "Salin range 4-bet",
    note3bet:
      "Statistik ini ialah bahagian daripada range open anda, bukan daripada semua tangan. Value 4-bet tertumpu pada QQ+/AK (bagi open UTG, pada AA-KK, manakala QQ lebih banyak call), ditambah sedikit bluff seperti A5s-A4s (lebih banyak bagi open SB, termasuk broadway offsuit seperti AJo dan KQo). Range call berasaskan pair dan broadway suited; tanpa posisi, range call lebih sempit berbanding opener yang sama ketika ada posisi. Connector jarang call apabila UTG open (sebahagian T9s, serta sedikit 98s menentang 3-bet BTN); dari posisi lain, lebih banyak connector turut dalam call.",
    squeezeNote:
      "Squeeze ialah 3-bet apabila sudah ada yang open dan ada yang call (sekitar 11-12bb di sini). " +
      "Kehadiran caller menjadikan jumlah defend lebih ketat berbanding heads-up dan menolak 3-bet " +
      "ke arah value. Overcall (call selepas pemain lain sudah call open) lebih sesuai untuk tangan " +
      "suited dan connected yang boleh jadi nuts dalam pot multiway.",
    how3bet2:
      "Jika merah + hijau tidak memenuhi kotak, selebihnya di-fold. Kotak dua warna mencampurkan " +
      "4-bet dengan call. Tangan di luar range open tidak pernah sampai ke spot ini, jadi ia kekal kosong.",
    intro: "Range open mengikut posisi (RFI) — tangan mana yang patut anda raise apabila semua orang sudah fold sebelum anda? Andaian: cash game 6-max, 100bb, open 2.5bb. Kotak yang terisi sebahagian menandakan tangan marginal yang keputusan open-nya berbeza antara sumber awam (tinggi isian = bahagian sumber yang menyokong open).",
    provenanceNote: "Konsensus sumber awam + terbitan dalaman — bukan hasil pengiraan solver. Lihat “Bagaimana carta ini dibina?” di bawah.",
    introDefend:
      "Cara bertindak balas apabila ada yang open sebelum anda — matchup yang paling kerap berlaku. " +
      "Merah = 3-bet, hijau = call, dan tinggi isian kotak (merah + hijau) ialah jumlah kekerapan defend anda. " +
      "Cash game 6-max, 100bb, open 2.5bb (3bb untuk open dari SB).",
    legendOpen: "Open (100%)",
    legendMixed: "Tangan marginal (tinggi = bahagian sumber yang menyokong open)",
    legendFold: "Fold",
    legend3bet: "3-bet",
    legendCall: "Call",
    legendMixedDefend: "Tinggi = kekerapan (kotak dua warna = campuran)",
    stat3bet: "% 3-bet",
    statCall: "% call",
    statTotal: "Jumlah defend",
    copy3bet: "Salin range 3-bet",
    copyCall: "Salin range call",
    sbNote:
      "Di SB, menghadapi open dari BTN, pilihannya pada dasarnya 3-bet atau fold — anda out of " +
      "position dan BB masih belum bertindak, jadi call membuatkan anda menanggung dua kelemahan sekali gus.",
    ipNote:
      "Walaupun anda ada posisi, range open dari early position memang kuat, dan call berisiko kena " +
      "squeeze oleh blind yang belum bertindak. Sebab itu defend in position ialah range sempit " +
      "yang berpaksikan 3-bet, dengan call terhad terutamanya kepada pair dan tangan suited terbaik.",
    statPercent: "% open",
    statCombos: "Combo di-open",
    statHands: "Tangan di-open",
    statMixed: "Tangan marginal",
    // ⚠ EquityPage.rangeNote가 이 버튼 이름을 «글자까지» 그대로 인용한다
    copy: "Salin teks range",
    copied: "✓ Disalin",
    // «Range OOP / Range IP» = 사이드바 ①·②와 같은 글자
    sendOop: "① Hantar ke Range OOP",
    sendIp: "② Hantar ke Range IP",
    howTitle: "Cara membaca carta ini",
    how1: "Garis pepenjuru dari kiri atas ke kanan bawah ialah pair; di atas pepenjuru ialah suited; di bawahnya offsuit.",
    how2: "Kotak yang terisi sebahagian menandakan tangan marginal yang keputusan open-nya berbeza antara sumber. Tinggi isian menunjukkan bahagian sumber yang menyokong open, bukan hasil pengiraan solver.",
    how3: "Butang [Hantar ke Range] memuatkan range ini ke editor Spot tersuai — cuba kira sendiri permainan postflop-nya.",
    howDefend2:
      "Jika merah + hijau tidak memenuhi seluruh kotak, selebihnya di-fold. Kotak dua warna mencampurkan 3-bet dengan call mengikut nisbah tersebut.",
    howDefend3:
      "Tampal range yang disalin ke ruangan range Spot tersuai (① / ②) untuk mengira sendiri permainan postflop dengan range defend ini.",
    sourceTitle: "Bagaimana carta ini dibina?",
    sourceBody: "Kami membandingkan beberapa sumber GTO yang terbuka kepada umum, tangan demi tangan, untuk membina range konsensus, lalu menandakan tangan marginal yang berbeza antara sumber mengikut bahagian sumber yang menyokong open (75/50/25%). BTN dan SB turut dibandingkan dengan range yang disahkan solver daripada Spot belajar dalam aplikasi ini.",
    // 날짜도 언어다 — ms는 DD/MM/YYYY 계열이라 여기서는 MM/YYYY (리서치 §1-2)
    sourceList:
      "Sumber awam yang dibandingkan: nlh.poker · Preflop Wizard · HoldemPro · " +
      "The Felt (about-poker.com) · BeyondGTO · ThinkGTO (kekerapan solved BB vs SB) · " +
      "GTO Gecko · RiverOdds (rujukan defend) · blog GTO Wizard · FreeBetRange " +
      "(defend IP & prinsip squeeze) · 888poker · Run It Once (kekerapan vs 3-bet) " +
      "+ range Spot belajar kami sendiri (dikumpulkan 08/2026)",
    phase2: "Matchup dan senario lain akan ditambah secara berperingkat.",
  },
  tr: {
    modeRfi: "Açılış (RFI)",
    modeDefend: "Açılışa karşı (savunma)",
    mode3bet: "3-bet'e karşı (açılıştan sonra)",
    mode4bet: "4-bet'e karşı (3-bet'ten sonra)",
    intro4bet:
      "3-bet'ine 4-bet geldiğinde nasıl cevap vereceğin — kırmızı 5-bet (all-in), yeşil call, geri kalan her şey fold. Sıklıklar 3-bet yapmış olmana göre verilir; bu yüzden hiç 3-bet yapmadığın eller boş. 6-max cash, 100bb. 4-bet boyutları: BB 11bb 3-bet → 24bb · SB 10bb 3-bet → 22bb · sonraki pozisyonlar (CO·BTN) 7,5bb 3-bet → 19bb · SB open'ına karşı BB 9bb 3-bet → 22bb.",
    legend5bet: "5-bet (all-in)",
    legendCond4bet: "Boş = baştan hiç 3-bet yapılmayan el",
    stat5bet: "5-bet oranı",
    statContinue4bet: "Devam oranı (3-bet'lere göre)",
    copy5bet: "5-bet range'ini kopyala",
    note4bet:
      "İstatistikler 3-bet range'inin içindeki paylardır. 100bb'de 5-bet fiilen all-in demektir — value ağırlıkla AA ve KK ile yapılır (ara sıra call ile tuzak kurulur); blöf içeren BTN·SB 4-bet'lerine karşı QQ ve AK de 5-bet karıştırır, ama dar CO·HJ·UTG 4-bet'lerine karşı call edilir (UTG 4-bet'ine karşı KK bile call edilir). Call kararını pot oranı değil equity realization belirler: pozisyonu olan taraf (3-bet'i BTN·CO yaptıysa) call'ları TT·AJs gibi orta güçteki ellere kadar genişletir (UTG 4-bet'ine karşı yalnızca JJ·TT), blöfü bol SB 4-bet'iyle karşılaşan BB vs SB ise 99–66·ATs·KQs·AJo–ATo'ya kadar daha da genişletir; pozisyon dışından 3-bet yapan BB ise dar CO·HJ·UTG 4-bet'lerine karşı QQ·JJ·AK etrafında dar tutar (blöf içeren BTN 4-bet'ine karşı TT–77·AJs–ATs·AQo'ya kadar iner). Ama her şeyi fold etme, çünkü rakibin 4-bet range'inde A5s–A4s gibi blöfler de var.",
    how4bet2:
      "Kırmızı + yeşil hücreyi doldurmuyorsa kalan kısım fold'dur. İki rengin birlikte " +
      "olduğu hücrelerde 5-bet ve call karma oynanır. 3-bet range'inin dışındaki eller bu " +
      "spota hiç gelmez, bu yüzden boştur.",
    intro3bet:
      "Open-raise'ine 3-bet geldiğinde nasıl cevap vereceğin — kırmızı 4-bet, yeşil call, geri kalan her şey fold. Sıklıklar açmış olmana göre verilir; bu yüzden hiç açmadığın eller boş. 6-max cash, 100bb, 2,5bb open (SB açarsa 3bb); 3-bet BB'den 11bb, SB'den 10bb (SB open'ına karşı BB'den 9bb), arkandaki pozisyonlardan 7,5bb.",
    legend4bet: "4-bet",
    legendCond: "Boş = baştan hiç açılmayan el",
    stat4bet: "4-bet oranı",
    statContinue: "Devam oranı (açılışlara göre)",
    copy4bet: "4-bet range'ini kopyala",
    note3bet:
      "İstatistikler tüm ellerin değil, açılış range'inin içindeki paylardır. 4-bet value'su QQ+/AK etrafında toplanır (UTG open'ında AA–KK etrafında; QQ çoğunlukla call), A5s–A4s gibi birkaç blöf de karışır (SB open'ında daha çok; AJo, KQo gibi offsuit broadway'ler de). Call range'inin iskeleti çiftler ve suited broadway'lerdir; pozisyonsuzken aynı açıcının pozisyondaki range'inden daha dardır. UTG açtığında connector'larla call az (T9s'in bir kısmı, BTN 3-bet'ine karşı biraz da 98s); diğer pozisyonlarda call'a daha çok connector karışır.",
    squeezeNote:
      "Squeeze, pot'ta hem açan hem de call eden biri varken yapılan 3-bet'tir (burada " +
      "yaklaşık 11–12bb). Call eden oyuncu toplam savunmayı heads-up'a göre daraltır ve " +
      "3-bet'i value'ya doğru iter. Overcall'larda multiway pot'ta nuts yapabilen suited, " +
      "connected eller öne çıkar.",
    how3bet2:
      "Kırmızı + yeşil hücreyi doldurmuyorsa kalan kısım fold'dur. İki rengin birlikte " +
      "olduğu hücrelerde 4-bet ve call karma oynanır. Açılış range'inin dışındaki eller bu " +
      "spota hiç gelmez, bu yüzden boştur.",
    intro: "Pozisyona göre açılış range'leri (RFI) — herkes sana kadar fold ettiğinde hangi ellerle raise yapmalısın? Temel: 6-max cash, 100bb, 2,5bb open. Kısmen dolu hücreler, açılıp açılmaması konusunda herkese açık kaynakların ayrıştığı sınırdaki elleri gösterir (dolgu yüksekliği = açmayı öneren kaynakların payı).",
    provenanceNote: "Herkese açık kaynakların uzlaşısı + kendi türettiğimiz kısımlar — solver çıktısı değil. Kaynaklar için aşağıdaki “Bu tablo nasıl hazırlandı?” bölümüne bak.",
    introDefend:
      "Senden önce biri open-raise yaptığında nasıl cevap vereceğin — en sık görülen " +
      "eşleşmeler. Kırmızı 3-bet, yeşil call; üst üste binen yükseklik toplam " +
      "savunma sıklığın. 6-max cash, 100bb, 2,5bb open (SB açarsa 3bb).",
    legendOpen: "Open (%100)",
    legendMixed: "Sınırdaki eller (dolgu = açmayı öneren kaynakların payı)",
    legendFold: "Fold",
    legend3bet: "3-bet",
    legendCall: "Call",
    legendMixedDefend: "Dolgu yüksekliği = sıklık (bölünmüş hücreler karma)",
    stat3bet: "3-bet oranı",
    statCall: "Call oranı",
    statTotal: "Toplam savunma",
    copy3bet: "3-bet range'ini kopyala",
    copyCall: "Call range'ini kopyala",
    sbNote:
      "SB'de BTN open'ına karşı neredeyse her zaman ya 3-bet ya fold oynarsın — pozisyon " +
      "dışındasın ve BB hâlâ arkanda, bu yüzden call etmek iki dezavantajı birden " +
      "sırtına yükler.",
    ipNote:
      "Pozisyonda olsan bile erken pozisyondan gelen açılış range'i güçlüdür ve call " +
      "etmek, arkada kalan blind'lardan squeeze yeme riskini de getirir. Bu yüzden " +
      "pozisyondaki savunma dar ve 3-bet ağırlıklı bir range'dir; call'lar çoğunlukla " +
      "çiftler ve premium suited ellerle sınırlı kalır.",
    statPercent: "Açılış oranı",
    statCombos: "Açılan combo",
    statHands: "Açılan el",
    statMixed: "Sınırdaki el",
    copy: "Range metnini kopyala",
    copied: "✓ Kopyalandı",
    sendOop: "① OOP range'e gönder",
    sendIp: "② IP range'e gönder",
    howTitle: "Nasıl okunur",
    how1: "Sol üstten sağ alta inen köşegen çiftlerdir; üstü (sağ) suited, altı (sol) offsuit ellerdir.",
    how2: "Kısmen dolu hücreler, açılıp açılmaması konusunda kaynakların ayrıştığı sınırdaki elleri gösterir. Dolgu yüksekliği açmayı öneren kaynakların payını gösterir; solver sonucu değildir.",
    how3: "[Range'e gönder] düğmeleri bu range'i özel spot range düzenleyicisine yükler — postflop oyunu kendin çözmeyi dene.",
    howDefend2:
      "Kırmızı + yeşil hücreyi tamamen doldurmuyorsa kalan kısım fold'dur. İki rengin birlikte göründüğü hücrelerde 3-bet ve call bu oranlarda karma oynanır.",
    howDefend3:
      "Kopyaladığın range'i özel spot range alanlarına (① / ②) yapıştır ve bu savunma range'iyle postflop oyunu kendin çöz.",
    sourceTitle: "Bu tablo nasıl hazırlandı?",
    sourceBody: "Ücretsiz yayımlanmış birkaç GTO kaynağını el el karşılaştırarak bir uzlaşı range'i oluşturduk; kaynakların ayrıştığı sınırdaki elleri, açmayı öneren kaynakların payıyla (%75/%50/%25) işaretledik. BTN ve SB ayrıca bu uygulamanın Örnek spotlar bölümünde kullanılan, solver ile doğrulanmış range'lerle de karşılaştırıldı.",
    sourceList:
      "Karşılaştırılan herkese açık kaynaklar: nlh.poker · Preflop Wizard · HoldemPro · " +
      "The Felt (about-poker.com) · BeyondGTO · ThinkGTO (BB vs SB çözülmüş sıklıklar) · " +
      "GTO Gecko · RiverOdds (savunma referansları) · GTO Wizard blogu · FreeBetRange " +
      "(IP savunma ve squeeze ilkeleri) · 888poker · Run It Once (3-bet'e karşı " +
      "sıklıklar) + kendi örnek spot range'lerimiz (toplanma: 08.2026)",
    phase2: "Yeni eşleşmeler ve senaryolar eklemeye devam edeceğiz.",
  },
  vi: {
    modeRfi: "Open (RFI)",
    modeDefend: "vs Open (phòng thủ)",
    mode3bet: "vs 3-bet (sau open)",
    mode4bet: "vs 4-bet (sau 3-bet)",
    intro4bet:
      "Cách phản ứng khi 3-bet của bạn bị 4-bet — đỏ là 5-bet (all-in), xanh lá là call, phần còn lại là fold. Tần suất tính với điều kiện bạn đã 3-bet, nên những tay bài bạn không bao giờ 3-bet được để trống. Cash 6-max, 100bb. Kích thước 4-bet: BB 3-bet 11bb → 24bb · SB 3-bet 10bb → 22bb · các vị trí sau (CO·BTN) 3-bet 7,5bb → 19bb · BB gặp open của SB 3-bet 9bb → 22bb.",
    legend5bet: "5-bet (all-in)",
    legendCond4bet: "Trống = ngay từ đầu không 3-bet",
    stat5bet: "Tỷ lệ 5-bet",
    statContinue4bet: "Tiếp tục (trong range 3-bet)",
    copy5bet: "Sao chép range 5-bet",
    note4bet:
      "Các chỉ số là tỷ lệ trong range 3-bet của bạn. Ở 100bb, 5-bet thực chất là all-in — value tập trung vào AA·KK (thỉnh thoảng gài bẫy bằng call); trước 4-bet có lẫn bluff của BTN·SB thì QQ·AK cũng trộn 5-bet, còn trước 4-bet hẹp của CO·HJ·UTG thì call (trước 4-bet của UTG thì cả KK cũng call). Quyết định call dựa vào khả năng hiện thực hóa equity, không phải pot odds: bên có vị trí (khi BTN·CO 3-bet) nới call đến các tay bài trung bình như TT·AJs (trước 4-bet của UTG thì chỉ đến JJ·TT), còn BB vs SB trước 4-bet nhiều bluff của SB thì nới rộng thêm đến 99–66·ATs·KQs·AJo–ATo; BB 3-bet không có vị trí thì thu hẹp quanh QQ·JJ·AK trước 4-bet hẹp của CO·HJ·UTG (trước 4-bet có lẫn bluff của BTN thì mở đến TT–77·AJs–ATs·AQo). Nhưng đừng fold hết, vì range 4-bet của đối thủ có lẫn bluff như A5s–A4s.",
    how4bet2:
      "Nếu đỏ + xanh lá không lấp đầy ô, phần còn lại là fold. Ô có cả hai " +
      "màu là hỗn hợp giữa 5-bet và call. Tay bài ngoài range 3-bet không bao giờ " +
      "gặp spot này nên để trống.",
    intro3bet:
      "Cách phản ứng khi open-raise của bạn bị 3-bet — đỏ là 4-bet, xanh lá là call, phần còn lại là fold. Tần suất tính với điều kiện bạn đã open, nên những tay bài bạn không bao giờ open được để trống. Cash 6-max, 100bb, open 2,5bb (SB open 3bb); 3-bet 11bb từ BB và 10bb từ SB (BB gặp open của SB là 9bb), 7,5bb từ các vị trí sau bạn.",
    legend4bet: "4-bet",
    legendCond: "Trống = ngay từ đầu không open",
    stat4bet: "Tỷ lệ 4-bet",
    statContinue: "Tiếp tục (trong range open)",
    copy4bet: "Sao chép range 4-bet",
    note3bet:
      "Các chỉ số là tỷ lệ trong range open của bạn, không phải trên tất cả tay bài. Value 4-bet tập trung vào QQ+/AK (khi open từ UTG thì chủ yếu là AA–KK, còn QQ phần lớn call), kèm một ít bluff như A5s–A4s (khi open từ SB thì nhiều hơn, gồm cả broadway khác chất như AJo, KQo). Range call dựa trên các đôi và broadway đồng chất; khi không có vị trí, range call hẹp hơn so với cùng người open khi có vị trí. Khi UTG open thì ít call bằng connector (một phần T9s, thêm một ít 98s khi gặp 3-bet từ BTN); ở các vị trí khác, nhiều connector hơn có trong range call.",
    squeezeNote:
      "Squeeze là 3-bet khi trong pot đã có cả bên open lẫn bên call (ở đây " +
      "khoảng 11–12bb). Bên call khiến tổng phòng thủ chặt hơn so với đối đầu tay đôi và " +
      "đẩy 3-bet nghiêng về value. Overcall ưu tiên các tay đồng chất, liền nhau " +
      "có thể thành nuts khi nhiều người (multiway).",
    how3bet2:
      "Nếu đỏ + xanh lá không lấp đầy ô, phần còn lại là fold. Ô có cả hai " +
      "màu là hỗn hợp giữa 4-bet và call. Tay bài ngoài range open không bao giờ gặp " +
      "spot này nên để trống.",
    intro: "Range open theo vị trí (RFI) — nên raise tay bài nào khi mọi người fold đến bạn? Dựa trên cash 6-max, 100bb, open 2,5bb. Ô được tô một phần là tay bài ranh giới, nơi các nguồn công khai không thống nhất về việc open (chiều cao phần tô = tỷ lệ nguồn ủng hộ open).",
    provenanceNote: "Đồng thuận từ nguồn công khai + suy luận nội bộ — không phải kết quả solver. Xem “Bảng này được làm thế nào?” bên dưới.",
    introDefend:
      "Cách phản ứng khi có người open-raise trước bạn — các cặp đối đầu " +
      "phổ biến nhất. Đỏ là 3-bet, xanh lá là call, tổng chiều cao là " +
      "tần suất phòng thủ của bạn. Cash 6-max, 100bb, open 2,5bb (SB open 3bb).",
    legendOpen: "Open (100%)",
    legendMixed: "Tay ranh giới (phần tô = tỷ lệ nguồn ủng hộ open)",
    legendFold: "Fold",
    legend3bet: "3-bet",
    legendCall: "Call",
    legendMixedDefend: "Chiều cao phần tô = tần suất (ô có hai màu là hỗn hợp)",
    stat3bet: "Tỷ lệ 3-bet",
    statCall: "Tỷ lệ call",
    statTotal: "Tổng phòng thủ",
    copy3bet: "Sao chép range 3-bet",
    copyCall: "Sao chép range call",
    sbNote:
      "Ở SB, trước một lần open từ BTN bạn gần như chỉ có 3-bet hoặc fold — bạn " +
      "không có vị trí và BB vẫn chưa hành động, nên call sẽ khiến bạn chịu " +
      "cả hai bất lợi cùng lúc.",
    ipNote:
      "Dù có vị trí, range open từ vị trí đầu vẫn mạnh, và " +
      "call còn có nguy cơ bị squeeze từ các blind chưa hành động. Vì vậy " +
      "range phòng thủ khi có vị trí khá hẹp, chủ yếu là 3-bet, còn call phần lớn " +
      "chỉ giới hạn ở các đôi và tay bài đồng chất mạnh nhất.",
    statPercent: "Tỷ lệ open",
    statCombos: "Combo open",
    statHands: "Tay bài open",
    statMixed: "Tay ranh giới",
    copy: "Sao chép range",
    copied: "✓ Đã sao chép",
    sendOop: "① Gửi đến Range OOP",
    sendIp: "② Gửi đến Range IP",
    howTitle: "Cách đọc bảng",
    how1: "Đường chéo từ trên trái xuống dưới phải là các đôi; phía trên (bên phải) là đồng chất, phía dưới (bên trái) là khác chất.",
    how2: "Ô được tô một phần là tay bài ranh giới, nơi các nguồn không thống nhất có nên open hay không. Chiều cao phần tô thể hiện tỷ lệ nguồn ủng hộ open, không phải kết quả solver.",
    how3: "Nút [① Gửi đến Range OOP] / [② Gửi đến Range IP] nạp range này vào trình chỉnh sửa range của spot tùy chỉnh — hãy thử tự giải phần chơi postflop.",
    howDefend2:
      "Nếu đỏ + xanh lá không lấp đầy cả ô, phần còn lại là fold. Ô có cả hai màu là hỗn hợp 3-bet và call theo đúng tỷ lệ đó.",
    howDefend3:
      "Dán range đã sao chép vào ô nhập range của spot tùy chỉnh (① / ②) để tự giải phần chơi postflop với range phòng thủ này.",
    sourceTitle: "Bảng này được làm thế nào?",
    sourceBody: "Chúng tôi đối chiếu từng tay bài giữa nhiều tài liệu GTO công khai miễn phí để tạo range đồng thuận, và đánh dấu những tay ranh giới mà các nguồn không thống nhất bằng tỷ lệ nguồn ủng hộ open (75/50/25%). BTN và SB còn được đối chiếu với các range đã kiểm chứng bằng solver dùng trong Spot mẫu của ứng dụng này.",
    sourceList:
      "Nguồn công khai đã đối chiếu: nlh.poker · Preflop Wizard · HoldemPro · " +
      "The Felt (about-poker.com) · BeyondGTO · ThinkGTO (tần suất solver BB vs SB) · " +
      "GTO Gecko · RiverOdds (mốc phòng thủ) · blog GTO Wizard · FreeBetRange " +
      "(nguyên tắc phòng thủ IP & squeeze) · 888poker · Run It Once (tần suất vs " +
      "3-bet) + range spot mẫu của chúng tôi (thu thập 08/2026)",
    phase2: "Chúng tôi sẽ tiếp tục bổ sung thêm cặp đối đầu và tình huống.",
  },
  ru: {
    modeRfi: "Опен (RFI)",
    modeDefend: "vs опен (защита)",
    mode3bet: "vs 3-бет (после опена)",
    mode4bet: "vs 4-бет (после 3-бета)",
    intro4bet:
      "Как отвечать, когда на твой 3-бет делают 4-бет: красный — 5-бет (олл-ин), зелёный — колл, всё остальное — фолд. Частоты считаются только для рук из диапазона 3-бета, поэтому руки, с которыми 3-бет не делают, пустые. Кэш 6-max, 100bb. Размеры 4-бета: BB делает 3-бет 11bb → 24bb · SB — 10bb → 22bb · поздние позиции (CO·BTN) — 7,5bb → 19bb · BB против опена SB — 9bb → 22bb.",
    legend5bet: "5-бет (олл-ин)",
    legendCond4bet: "Пусто = рука вне диапазона 3-бета",
    stat5bet: "Частота 5-бета",
    statContinue4bet: "Продолжение (в диапазоне 3-бета)",
    copy5bet: "Копировать диапазон 5-бета",
    note4bet:
      "Доли считаются от твоего диапазона 3-бета. При 100bb 5-бет по сути означает олл-ин — вэлью строится на AA·KK (иногда их слоуплеят коллом); против 4-бетов BTN·SB, где много блефов, QQ·AK тоже подмешивают 5-бет, а против узких 4-бетов CO·HJ·UTG отвечают коллом (против 4-бета UTG коллом отвечает даже KK). Коллы определяются реализацией эквити, а не шансами банка: в позиции (если 3-бет делали BTN·CO) коллы расширяются до средних рук вроде TT·AJs (против 4-бета UTG — только JJ·TT), BB против SB, отвечая на 4-бет SB с большим количеством блефов, расширяет коллы ещё дальше — до 99–66·ATs·KQs·AJo–ATo, а BB, делающий 3-бет без позиции, против узких 4-бетов CO·HJ·UTG ограничивается QQ·JJ·AK (против 4-бета BTN, где много блефов, — вплоть до TT–77·AJs–ATs·AQo). Но не фолди всё подряд: в диапазоне 4-бета соперника есть блефы вроде A5s–A4s.",
    how4bet2:
      "Если красный и зелёный не заполняют ячейку целиком, остаток — фолд. Ячейки с обоими " +
      "цветами смешивают 5-бет и колл. Руки вне диапазона 3-бета в этот спот " +
      "не попадают, поэтому они пустые.",
    intro3bet:
      "Как отвечать, когда на твой опен-рейз делают 3-бет: красный — 4-бет, зелёный — колл, всё остальное — фолд. Частоты считаются только для рук из диапазона опена, поэтому руки, с которыми не открываются, пустые. Кэш 6-max, 100bb, опен 2,5bb (3bb при опене с SB); 3-бет с BB — 11bb, с SB — 10bb (BB против опена SB — 9bb), с позиций после тебя — 7,5bb.",
    legend4bet: "4-бет",
    legendCond: "Пусто = рука вне диапазона опена",
    stat4bet: "Частота 4-бета",
    statContinue: "Продолжение (в диапазоне опена)",
    copy4bet: "Копировать диапазон 4-бета",
    note3bet:
      "Доли считаются от твоего диапазона опена, а не от всех рук. Вэлью 4-бета — QQ+/AK (при опене с UTG — AA–KK, а QQ чаще идёт в колл) с примесью блефов вроде A5s–A4s (при опене с SB блефов больше, в том числе разномастные бродвеи вроде AJo и KQo). Основа диапазона колла — пары и одномастные бродвеи; без позиции он уже, чем у того же опенера в позиции. При опене с UTG коннекторы идут в колл редко (часть T9s и немного 98s против 3-бета с BTN); с остальных позиций в колл попадает больше коннекторов.",
    squeezeNote:
      "Сквиз — это 3-бет после опена и колла (здесь около " +
      "11–12bb). Из-за коллера общая защита становится уже, чем в хедз-апе, " +
      "а 3-бет смещается к вэлью. Для оверколла лучше всего подходят одномастные связанные руки, " +
      "которые могут собрать натс в мультивее.",
    how3bet2:
      "Если красный и зелёный не заполняют ячейку целиком, остаток — фолд. Ячейки с обоими " +
      "цветами смешивают 4-бет и колл. Руки вне диапазона опена в этот спот " +
      "не попадают, поэтому они пустые.",
    intro: "Диапазоны опена по позициям (RFI) — какие руки рейзить, если до тебя все сфолдили? Кэш 6-max, 100bb, опен 2,5bb. Частично закрашенные ячейки — пограничные руки, по которым открытые источники расходятся насчёт опена (высота заливки = доля источников за опен).",
    provenanceNote: "Консенсус открытых источников + собственная доработка — не результат солвера. Подробнее — в блоке «Как составлен этот чарт?» ниже.",
    introDefend:
      "Как отвечать на опен-рейз перед тобой — самые частые " +
      "пары позиций. Красный — 3-бет, зелёный — колл, общая высота — " +
      "твоя частота защиты. Кэш 6-max, 100bb, опен 2,5bb (3bb при опене с SB).",
    legendOpen: "Опен (100%)",
    legendMixed: "Пограничные руки (заливка = доля источников за опен)",
    legendFold: "Фолд",
    legend3bet: "3-бет",
    legendCall: "Колл",
    legendMixedDefend: "Высота заливки = частота (разделённые ячейки — смешанная стратегия)",
    stat3bet: "Частота 3-бета",
    statCall: "Частота колла",
    statTotal: "Частота защиты",
    copy3bet: "Копировать диапазон 3-бета",
    copyCall: "Копировать диапазон колла",
    sbNote:
      "На SB против опена с BTN играй по сути 3-бет или фолд: ты " +
      "без позиции, а BB ещё ходит после тебя, так что колл собирает " +
      "оба минуса сразу.",
    ipNote:
      "Даже в позиции диапазон опена с ранних позиций сильный, а " +
      "колл рискует нарваться на сквиз от блайндов, которым ещё предстоит ход. Поэтому защита " +
      "в позиции — узкий диапазон с упором на 3-бет, а коллы в основном " +
      "ограничены парами и сильнейшими одномастными руками.",
    statPercent: "Частота опена",
    statCombos: "Комбо в опене",
    statHands: "Рук в опене",
    statMixed: "Пограничные руки",
    copy: "Копировать диапазон",
    copied: "✓ Скопировано",
    sendOop: "① В диапазон OOP",
    sendIp: "② В диапазон IP",
    howTitle: "Как читать чарт",
    how1: "Диагональ из левого верхнего угла в правый нижний — пары; выше неё (справа) — одномастные руки, ниже (слева) — разномастные.",
    how2: "Частично закрашенные ячейки — пограничные руки, по которым источники расходятся, открываться ли. Высота заливки показывает долю источников за опен, а не результат солвера.",
    how3: "Кнопки [① В диапазон OOP] и [② В диапазон IP] загружают этот диапазон в редактор диапазонов своего спота — попробуй рассчитать постфлоп.",
    howDefend2:
      "Если красный и зелёный не заполняют ячейку целиком, остаток — фолд. Ячейки с обоими цветами смешивают 3-бет и колл в этой пропорции.",
    howDefend3:
      "Вставь скопированный диапазон в поля диапазонов своего спота (① / ②), чтобы рассчитать постфлоп с этим диапазоном защиты.",
    sourceTitle: "Как составлен этот чарт?",
    sourceBody: "Мы сверили по каждой руке несколько бесплатных открытых GTO-материалов и собрали консенсусный диапазон, а пограничные руки, по которым источники расходятся, отметили долей источников за опен (75/50/25%). Диапазоны BTN и SB дополнительно сверены с проверенными солвером диапазонами из раздела «Учебные споты» этого приложения.",
    sourceList:
      "Сверенные открытые источники: nlh.poker · Preflop Wizard · HoldemPro · " +
      "The Felt (about-poker.com) · BeyondGTO · ThinkGTO (частоты солвера BB vs SB) · " +
      "GTO Gecko · RiverOdds (ориентиры защиты) · блог GTO Wizard · FreeBetRange " +
      "(принципы защиты в позиции и сквиза) · 888poker · Run It Once (частоты vs " +
      "3-бет) + диапазоны наших учебных спотов (собрано 08.2026)",
    phase2: "Мы продолжим добавлять новые пары позиций и ситуации.",
  },
  ar: {
    modeRfi: "افتتاح (RFI)",
    modeDefend: "ضد الافتتاح (دفاع)",
    mode3bet: "ضد \u20663-bet\u2069 (بعد الافتتاح)",
    mode4bet: "ضد \u20664-bet\u2069 (بعد \u20663-bet\u2069)",
    intro4bet: "كيف ترد عندما يرد الخصم على الـ\u20663-bet\u2069 منك بـ\u20664-bet\u2069: الأحمر = \u20665-bet\u2069 (أول إن)، والأخضر = «كول»، وكل ما عداهما «فولد». التكرارات محسوبة على افتراض لعب الـ\u20663-bet\u2069، لذلك الأيدي الخارجة عن نطاق الـ\u20663-bet\u2069 فارغة. كاش \u20666-max\u2069، 100bb. أحجام الـ\u20664-bet\u2069: \u20663-bet\u2069 من BB بحجم 11bb يقابله \u20664-bet\u2069 بحجم 24bb · من SB بحجم 10bb يقابله 22bb · من المواقع المتأخرة (CO·BTN) بحجم 7.5bb يقابله 19bb · من BB ضد افتتاح SB بحجم 9bb يقابله 22bb.",
    legend5bet: "\u20665-bet\u2069 (أول إن)",
    legendCond4bet: "فارغ = اليد خارج نطاق الـ\u20663-bet\u2069",
    stat5bet: "نسبة الـ\u20665-bet\u2069",
    statContinue4bet: "المتابعة (ضمن نطاق الـ\u20663-bet\u2069)",
    copy5bet: "نسخ نطاق الـ\u20665-bet\u2069",
    note4bet: "النسب محسوبة من نطاق الـ\u20663-bet\u2069 لديك. مع ستاك 100bb يكون الـ\u20665-bet\u2069 عمليًا أول إن بحجم واحد — أيدي القيمة هي AA·KK (وأحيانًا تُلعب كفخ بالمجاراة)؛ أما QQ·AK فتمزج الـ\u20665-bet\u2069 فقط ضد \u20664-bet\u2069 كثير البلف من BTN·SB، وتجاري ضد \u20664-bet\u2069 الضيق من CO·HJ·UTG (ضد \u20664-bet\u2069 من UTG تجاري حتى KK). المجاراة تعتمد على تحقيق الإكويتي لا على احتمالات البوت: في الموقع (إذا كان الـ\u20663-bet\u2069 من BTN·CO) تتسع المجاراة إلى أيدٍ متوسطة مثل TT·AJs (ضد \u20664-bet\u2069 من UTG فقط JJ·TT)، وBB ضد SB، أمام \u20664-bet\u2069 كثير البلف من SB، يوسعها أكثر حتى \u206699–66·ATs·KQs·AJo–ATo\u2069؛ أما BB صاحب الـ\u20663-bet\u2069 خارج الموقع فيكتفي بـQQ·JJ·AK ضد \u20664-bet\u2069 الضيق من CO·HJ·UTG (وضد \u20664-bet\u2069 كثير البلف من BTN يصل حتى \u2066TT–77·AJs–ATs·AQo\u2069). هل تطوي كل شيء؟ لا — نطاق الـ\u20664-bet\u2069 يحوي أيدي بلف مثل \u2066A5s–A4s\u2069.",
    how4bet2: "إذا لم يملأ الأحمر والأخضر الخلية كلها فالباقي طي. الخلايا التي فيها اللونان تمزج الـ\u20665-bet\u2069 والمجاراة. الأيدي خارج نطاق الـ\u20663-bet\u2069 لا تصل إلى هذا الموقف، لذلك هي فارغة.",
    intro3bet: "كيف ترد عندما يرد الخصم على افتتاحك بـ\u20663-bet\u2069: الأحمر = \u20664-bet\u2069، والأخضر = «كول»، وكل ما عداهما «فولد». التكرارات محسوبة على افتراض الافتتاح، لذلك الأيدي التي لا تفتتح بها فارغة. كاش \u20666-max\u2069، 100bb، افتتاح 2.5bb (3bb عند الافتتاح من SB)؛ حجم الـ\u20663-bet\u2069 هو 11bb من BB و10bb من SB (9bb من BB ضد افتتاح SB)، و7.5bb من المواقع التي تلعب بعدك.",
    legend4bet: "\u20664-bet\u2069",
    legendCond: "فارغ = اليد خارج نطاق الافتتاح",
    stat4bet: "نسبة الـ\u20664-bet\u2069",
    statContinue: "المتابعة (ضمن نطاق الافتتاح)",
    copy4bet: "نسخ نطاق الـ\u20664-bet\u2069",
    note3bet: "النسب محسوبة من نطاق افتتاحك لا من كل الأيدي. أيدي القيمة في نطاق الـ\u20664-bet\u2069 تتركز في \u2066QQ+/AK\u2069 (عند الافتتاح من UTG هي \u2066AA–KK\u2069، وQQ تجاري غالبًا)، مع قليل من أيدي البلف مثل \u2066A5s–A4s\u2069 (أكثر عند الافتتاح من SB، ومنها أيدي برودواي من نقشين مختلفين مثل AJo وKQo). نطاق المجاراة مبني على الأزواج وأيدي برودواي من النقش نفسه، وخارج الموقع يكون أضيق من نطاق صاحب الافتتاح نفسه في الموقع. عند الافتتاح من UTG نادرًا ما تجاري الأيدي المتصلة (بعض T9s وقليل من 98s ضد \u20663-bet\u2069 من BTN)؛ ومن المقاعد الأخرى يدخل عدد أكبر منها في المجاراة.",
    squeezeNote: "السكويز (Squeeze) هو \u20663-bet\u2069 بعد افتتاح ومجاراة في البوت (هنا نحو 11–12bb). وجود المجاري يجعل الدفاع الكلي أضيق مما لو كان اللاعبان وحدهما، ويدفع الـ\u20663-bet\u2069 نحو القيمة. المجاراة الإضافية (Overcall) تناسب الأيدي المتصلة من النقش نفسه التي يمكن أن تصنع أقوى يد ممكنة في البوتات متعددة اللاعبين.",
    how3bet2: "إذا لم يملأ الأحمر والأخضر الخلية كلها فالباقي طي. الخلايا التي فيها اللونان تمزج الـ\u20664-bet\u2069 والمجاراة. الأيدي خارج نطاق الافتتاح لا تصل إلى هذا الموقف، لذلك هي فارغة.",
    intro: "نطاقات الافتتاح حسب الموقع (RFI) — بأي أيدٍ تفتتح إذا طوى الجميع قبلك؟ على أساس كاش \u20666-max\u2069، 100bb، افتتاح 2.5bb. الخلايا المملوءة جزئيًا أيدٍ حدية تختلف فيها المصادر المفتوحة حول الافتتاح (ارتفاع التعبئة = نسبة المصادر المؤيدة للافتتاح).",
    provenanceNote: "إجماع المصادر المفتوحة + استنتاج داخلي — ليست نتيجة السولفر. التفاصيل في «كيف صنعنا هذا المخطط؟» أدناه.",
    introDefend: "كيف ترد على افتتاح قبلك — أكثر أزواج المواقع شيوعًا. الأحمر = \u20663-bet\u2069، والأخضر = «كول»، والارتفاع الكلي = تكرار دفاعك. كاش \u20666-max\u2069، 100bb، افتتاح 2.5bb (3bb عند الافتتاح من SB).",
    legendOpen: "افتتاح (\u2066100%\u2069)",
    legendMixed: "الأيدي الحدية (التعبئة = نسبة المصادر المؤيدة للافتتاح)",
    legendFold: "فولد",
    legend3bet: "\u20663-bet\u2069",
    legendCall: "كول",
    legendMixedDefend: "ارتفاع التعبئة = التكرار (الخلايا المقسومة استراتيجية مختلطة)",
    stat3bet: "نسبة الـ\u20663-bet\u2069",
    statCall: "نسبة الكول",
    statTotal: "نسبة الدفاع",
    copy3bet: "نسخ نطاق الـ\u20663-bet\u2069",
    copyCall: "نسخ نطاق الكول",
    sbNote: "في SB ضد افتتاح BTN تلعب عمليًا \u20663-bet\u2069 أو تطوي: أنت خارج الموقع، ولا يزال على BB أن يلعب بعدك، فالمجاراة تجمع العيبين معًا.",
    ipNote: "حتى في الموقع، نطاق الافتتاح من المواقع المبكرة قوي، والمجاراة تعرضك لسكويز من SB أو BB، وهما لم يلعبا بعد. لذلك يكون نطاق الدفاع في الموقع ضيقًا ويرتكز على الـ\u20663-bet\u2069، والمجاراة تقتصر غالبًا على الأزواج وأقوى الأيدي من النقش نفسه.",
    statPercent: "نسبة الافتتاح",
    statCombos: "تركيبات الافتتاح",
    statHands: "أيدي الافتتاح",
    statMixed: "الأيدي الحدية",
    copy: "نسخ النطاق",
    copied: "✓ تم النسخ",
    sendOop: "① إلى نطاق OOP",
    sendIp: "② إلى نطاق IP",
    howTitle: "كيف تقرأ المخطط",
    how1: "القطر من أعلى اليسار إلى أسفل اليمين هو الأزواج؛ فوقه (يمينًا) الأيدي من النقش نفسه، وتحته (يسارًا) الأيدي من نقشين مختلفين.",
    how2: "الخلايا المملوءة جزئيًا أيدٍ حدية تختلف فيها المصادر حول الافتتاح. ارتفاع التعبئة يمثل نسبة المصادر المؤيدة للافتتاح، لا نتيجة السولفر.",
    how3: "الزران [① إلى نطاق OOP] و[② إلى نطاق IP] يحملان هذا النطاق إلى محرر النطاق في «موقف مخصّص» — جرّب حساب اللعب بعد الفلوب بنفسك.",
    howDefend2: "إذا لم يملأ الأحمر والأخضر الخلية كلها فالباقي طي. الخلايا التي يظهر فيها اللونان تمزج الـ\u20663-bet\u2069 والمجاراة بهذه النسب.",
    howDefend3: "الصق النطاق المنسوخ في حقلي النطاق في «موقف مخصّص» (① / ②) لتحسب بنفسك اللعب بعد الفلوب بنطاق الدفاع هذا.",
    sourceTitle: "كيف صنعنا هذا المخطط؟",
    sourceBody: "راجعنا عدة مصادر GTO منشورة مجانًا لكل يد على حدة لنبني نطاق إجماع، وحددنا الأيدي الحدية التي تختلف فيها المصادر بنسبة المصادر المؤيدة للافتتاح (\u206675/50/25%\u2069). كما قارنّا نطاقي BTN وSB بالنطاقات التي تحقق منها السولفر في «مواقف تدريبية» في هذا التطبيق.",
    sourceList: "المصادر المفتوحة التي راجعناها: \u2066nlh.poker\u2069 · \u2066Preflop Wizard\u2069 · HoldemPro · \u2066The Felt (about-poker.com)\u2069 · BeyondGTO · ThinkGTO (تكرارات السولفر لـBB ضد SB) · \u2066GTO Gecko\u2069 · RiverOdds (مراجع الدفاع) · مدونة \u2066GTO Wizard\u2069 · FreeBetRange (مبادئ الدفاع في الموقع والسكويز) · 888poker · \u2066Run It Once\u2069 (التكرارات ضد \u20663-bet\u2069) + نطاقات مواقفنا التدريبية (تاريخ الجمع: 08/2026)",
    phase2: "سنواصل إضافة أزواج مواقع وحالات جديدة.",
  },
  it: {
    modeRfi: "Apertura (RFI)",
    modeDefend: "Contro open raise",
    mode3bet: "Contro 3-bet (dopo l’apertura)",
    mode4bet: "Contro 4-bet (dopo la 3-bet)",
    intro4bet:
      "Come rispondere a una 4-bet dopo la tua 3-bet: rosso = 5-bet (all-in), verde = call, il resto = fold. Le frequenze sono condizionate alla 3-bet: le mani con cui non fai mai 3-bet sono vuote. Cash game 6-max, 100bb. Dimensioni delle 4-bet: 3-bet del BB a 11bb → 24bb · 3-bet dello SB a 10bb → 22bb · 3-bet dalle posizioni finali (CO·BTN) a 7,5bb → 19bb · 3-bet del BB a 9bb contro apertura dello SB → 22bb.",
    legend5bet: "5-bet (all-in)",
    legendCond4bet: "Vuoto = mano mai usata per la 3-bet",
    stat5bet: "5-bet %",
    statContinue4bet: "Continuazione % (del range di 3-bet)",
    copy5bet: "Copia range di 5-bet",
    note4bet:
      "Le statistiche indicano percentuali del tuo range di 3-bet. A 100bb, la 5-bet ha di fatto una sola dimensione: all-in. Per valore si usano AA·KK, con cui a volte si fa slow play chiamando; QQ·AK alternano la 5-bet solo contro le 4-bet ricche di bluff di BTN·SB, mentre chiamano contro i range ristretti di CO·HJ·UTG (contro una 4-bet di UTG chiama anche KK). Il call dipende dalla realizzazione dell’equity, non dalle pot odds: in posizione, chi ha fatto 3-bet da BTN·CO chiama anche mani di forza media come TT·AJs (contro una 4-bet di UTG solo JJ·TT). Il BB contro una 4-bet ricca di bluff dello SB allarga ulteriormente il call a 99-66·ATs·KQs·AJo-ATo. Fuori posizione, chi ha fatto 3-bet dal BB si limita a QQ·JJ·AK contro le 4-bet ristrette di CO·HJ·UTG; contro quelle ricche di bluff del BTN arriva invece a TT-77·AJs-ATs·AQo. Foldare tutto? No: il range di 4-bet contiene anche bluff come A5s-A4s.",
    how4bet2:
      "Se rosso e verde non riempiono la cella, la parte restante è fold. Le celle con entrambi i colori mescolano 5-bet e call. Le mani fuori dal range di 3-bet non arrivano mai a questo spot, quindi sono vuote.",
    intro3bet:
      "Come rispondere a una 3-bet dopo il tuo open raise: rosso = 4-bet, verde = call, il resto = fold. Le frequenze sono condizionate all’apertura: le mani con cui non apri mai sono vuote. Cash game 6-max, 100bb, apertura a 2,5bb (3bb dallo SB); 3-bet a 11bb dal BB e 10bb dallo SB (9bb per il BB contro l’apertura dello SB), a 7,5bb dalle posizioni successive alla tua.",
    legend4bet: "4-bet",
    legendCond: "Vuoto = mano mai usata per l’apertura",
    stat4bet: "4-bet %",
    statContinue: "Continuazione % (del range di apertura)",
    copy4bet: "Copia range di 4-bet",
    note3bet:
      "Le statistiche sono quote del tuo range di apertura, non di tutte le mani. Le 4-bet per valore si concentrano su QQ+/AK (AA-KK dopo apertura da UTG, con QQ che chiama soprattutto), insieme ad alcuni bluff come A5s-A4s. Dallo SB i bluff aumentano, includendo broadway offsuit come AJo e KQo. Il range di call si basa su coppie e broadway suited; fuori posizione è più ristretto rispetto al range in posizione dello stesso giocatore che ha aperto. Dopo apertura da UTG i connectors chiamano raramente: qualche T9s e, contro una 3-bet del BTN, un po’ di 98s. Dalle altre posizioni, più connectors entrano nel range di call.",
    squeezeNote:
      "Uno squeeze è una 3-bet in un piatto con un’apertura e un call (qui circa 11–12bb). La presenza del call restringe la difesa totale rispetto all’heads-up e orienta la 3-bet verso il valore. Gli overcall privilegiano mani suited e connesse che possono chiudere le nuts nei piatti multiway.",
    how3bet2:
      "Se rosso e verde non riempiono la cella, la parte restante è fold. Le celle con entrambi i colori mescolano 4-bet e call. Le mani fuori dal range di apertura non arrivano mai a questo spot, quindi sono vuote.",
    intro: "Range di apertura per posizione (RFI): con quali mani rilanci quando tutti prima di te hanno foldato? Riferimento: cash game 6-max, 100bb, apertura a 2,5bb. Le celle parzialmente riempite indicano mani al limite, sulle quali le fonti pubbliche non concordano: l’altezza corrisponde alla quota di fonti favorevoli all’apertura.",
    provenanceNote: "Consenso di fonti pubbliche e derivazioni interne; non sono risultati del solver. Vedi «Com’è stata costruita questa tabella?» qui sotto.",
    introDefend:
      "Come rispondere a un open raise prima di te, negli abbinamenti più comuni. Rosso = 3-bet, verde = call; l’altezza complessiva indica la frequenza di difesa totale. Cash game 6-max, 100bb, apertura a 2,5bb (3bb dallo SB).",
    legendOpen: "Apertura (100%)",
    legendMixed: "Mani al limite (altezza = quota di fonti favorevoli all’apertura)",
    legendFold: "Fold",
    legend3bet: "3-bet",
    legendCall: "Call",
    legendMixedDefend: "Altezza = frequenza (celle divise = strategia mista)",
    stat3bet: "3-bet %",
    statCall: "Call %",
    statTotal: "Difesa totale",
    copy3bet: "Copia range di 3-bet",
    copyCall: "Copia range di call",
    sbNote:
      "Dallo SB, contro un’apertura del BTN, la strategia è essenzialmente 3-bet o fold: sei fuori posizione e il BB deve ancora agire. Chiamando, ti ritrovi con entrambi gli svantaggi.",
    ipNote:
      "Anche in posizione, affronti un range forte quando l’apertura arriva dalle prime posizioni; chiamare espone inoltre allo squeeze dei bui che devono ancora agire. La difesa in posizione è quindi ristretta e si basa soprattutto sulla 3-bet, con call perlopiù limitati a coppie e mani premium suited.",
    statPercent: "Apertura %",
    statCombos: "Combo di apertura",
    statHands: "Mani di apertura",
    statMixed: "Mani al limite",
    copy: "Copia testo del range",
    copied: "✓ Copiato",
    sendOop: "① Invia a Range OOP",
    sendIp: "② Invia a Range IP",
    howTitle: "Come leggere la tabella",
    how1: "La diagonale dall’alto a sinistra al basso a destra contiene le coppie; sopra, a destra, trovi le mani suited; sotto, a sinistra, le offsuit.",
    how2: "Le celle parzialmente riempite indicano mani al limite, sulle quali le fonti non concordano se aprire. L’altezza rappresenta la quota di fonti favorevoli all’apertura, non un risultato del solver.",
    how3: "I pulsanti [① Invia a Range OOP] e [② Invia a Range IP] caricano questo range nell’editor di Spot personalizzato: prova a calcolare il gioco postflop.",
    howDefend2:
      "Se rosso e verde non riempiono tutta la cella, la parte restante è fold. Le celle con entrambi i colori mescolano 3-bet e call nelle proporzioni indicate.",
    howDefend3:
      "Incolla un range copiato nei campi di Spot personalizzato (① / ②) per calcolare il gioco postflop con questo range di difesa.",
    sourceTitle: "Com’è stata costruita questa tabella?",
    sourceBody: "Abbiamo confrontato mano per mano diverse risorse GTO pubblicate gratuitamente per costruire un range di consenso. Per le mani al limite sulle quali le fonti non concordano, indichiamo la quota di fonti favorevoli all’apertura (75/50/25%). I range di BTN e SB sono stati confrontati anche con quelli verificati dal solver e usati negli Esempi di questa app.",
    sourceList:
      "Fonti pubbliche confrontate: nlh.poker · Preflop Wizard · HoldemPro · The Felt (about-poker.com) · BeyondGTO · ThinkGTO (frequenze calcolate per BB vs SB) · GTO Gecko · RiverOdds (riferimenti per la difesa) · blog di GTO Wizard · FreeBetRange (principi di difesa IP e squeeze) · 888poker · Run It Once (frequenze contro 3-bet) + i range dei nostri esempi (raccolta: 08/2026)",
    phase2: "Continueremo ad aggiungere abbinamenti e situazioni.",
  },
  pl: {
    modeRfi: "Otwarcie (RFI)",
    modeDefend: "Obrona vs otwarcie",
    mode3bet: "Przeciw 3-betowi po otwarciu",
    mode4bet: "Przeciw 4-betowi po 3-becie",
    intro4bet:
      "Jak odpowiedzieć na 4-bet po swoim 3-becie? Czerwony oznacza 5-bet (all-in), zielony — sprawdzenie, reszta — pas. Częstotliwości odnoszą się do zakresu 3-betu, więc pola rąk, z którymi nigdy nie 3-betujesz, są puste. Gra gotówkowa 6-max, 100bb. Sizingi 4-betu: po 3-becie BB do 11bb → 24bb · po 3-becie SB do 10bb → 22bb · po 3-becie późnych pozycji (CO·BTN) do 7,5bb → 19bb · po 3-becie BB do 9bb przeciw otwarciu SB → 22bb.",
    legend5bet: "5-bet (all-in)",
    legendCond4bet: "Puste pole = ręka spoza zakresu 3-betu",
    stat5bet: "5-bet %",
    statContinue4bet: "Kontynuacja % (z 3-betów)",
    copy5bet: "Skopiuj zakres 5-betu",
    note4bet:
      "Statystyki pokazują procent zakresu 3-betu. Przy 100bb 5-bet ma w praktyce jeden sizing — all-in. Dla value 5-betuje się z AA·KK (czasem tylko sprawdza się z nimi, by zastawić pułapkę); z QQ·AK czasem wykonuje się 5-bet, ale tylko przeciw zakresom 4-betu BTN·SB z dużą liczbą blefów, a przeciw wąskim zakresom CO·HJ·UTG sprawdza się (przeciw 4-betowi UTG sprawdza się nawet z KK). O sprawdzeniu decyduje realizacja equity, a nie pot odds: na pozycji (3-bet z BTN·CO) zakres sprawdzenia rozszerza się o średnie ręce, takie jak TT·AJs (przeciw 4-betowi UTG tylko JJ·TT). BB przeciw SB, mierząc się z zakresem 4-betu SB bogatym w blefy, dodaje nawet 99-66·ATs·KQs·AJo-ATo. BB bez pozycji ogranicza sprawdzenia do QQ·JJ·AK przeciw wąskim 4-betom CO·HJ·UTG (przeciw 4-betowi BTN z licznymi blefami sprawdza nawet z TT-77·AJs-ATs·AQo). Czy z resztą rąk zawsze pasujesz? Nie — zakres 4-betu zawiera też blefy, np. A5s-A4s.",
    how4bet2:
      "Jeśli czerwony i zielony nie wypełniają całego pola, pozostała część oznacza pas. Dwa kolory w jednym polu oznaczają mieszanie 5-betów i sprawdzeń. Ręce spoza zakresu 3-betu nie trafiają do tego spotu, więc ich pola są puste.",
    intro3bet:
      "Jak odpowiedzieć na 3-bet po swoim otwarciu? Czerwony oznacza 4-bet, zielony — sprawdzenie, reszta — pas. Częstotliwości odnoszą się do zakresu otwarcia, więc pola rąk, z którymi nigdy nie otwierasz, są puste. Gra gotówkowa 6-max, 100bb, otwarcie do 2,5bb (3bb z SB); 3-bet do 11bb z BB i 10bb z SB (9bb z BB przeciw otwarciu SB) oraz 7,5bb z pozycji za tobą.",
    legend4bet: "4-bet",
    legendCond: "Puste pole = ręka spoza zakresu otwarcia",
    stat4bet: "4-bet %",
    statContinue: "Kontynuacja % (z otwarć)",
    copy4bet: "Skopiuj zakres 4-betu",
    note3bet:
      "Statystyki pokazują udział w zakresie otwarcia, a nie we wszystkich rękach. Podstawą 4-betów dla value jest QQ+/AK (AA-KK przy otwarciu UTG, a QQ głównie sprawdza), z domieszką blefów, np. A5s-A4s (więcej przy otwarciu SB, w tym broadwaye offsuit, takie jak AJo i KQo). Zakres sprawdzenia opiera się na parach i broadwayach suited; bez pozycji jest węższy niż zakres tego samego otwierającego na pozycji. Po otwarciu UTG connectory rzadko sprawdzają (część T9s i odrobina 98s przeciw 3-betowi BTN); z pozostałych pozycji częściej wchodzą do zakresu sprawdzenia.",
    squeezeNote:
      "Squeeze to 3-bet, gdy w puli jest już otwierający i sprawdzający (tutaj do około 11–12bb). Obecność sprawdzającego zawęża łączny zakres obrony w porównaniu z heads-up i przesuwa 3-bet w stronę value. W overcallach przeważają połączone ręce suited, które mogą trafić nuts w puli multiway.",
    how3bet2:
      "Jeśli czerwony i zielony nie wypełniają całego pola, pozostała część oznacza pas. Dwa kolory w jednym polu oznaczają mieszanie 4-betów i sprawdzeń. Ręce spoza zakresu otwarcia nie trafiają do tego spotu, więc ich pola są puste.",
    intro: "Zakresy otwarcia według pozycji (RFI) — z którymi rękami otwierać, gdy wszyscy przed tobą spasowali? Gra gotówkowa 6-max, 100bb, otwarcie do 2,5bb. Częściowo wypełnione pola oznaczają ręce graniczne, co do których źródła publiczne nie są zgodne (wysokość wypełnienia = udział źródeł zalecających otwarcie).",
    provenanceNote: "Zgodność źródeł publicznych i opracowanie własne — to nie są wyniki solvera. Zobacz poniżej „Jak powstały te tabele?”.",
    introDefend:
      "Jak zagrać po czyimś otwarciu — najczęstsze zestawienia pozycji. Czerwony oznacza 3-bet, zielony — sprawdzenie, a łączna wysokość wypełnienia — częstotliwość obrony. Gra gotówkowa 6-max, 100bb, otwarcie do 2,5bb (3bb z SB).",
    legendOpen: "Otwarcie (100%)",
    legendMixed: "Ręce graniczne (wypełnienie = udział źródeł za otwarciem)",
    legendFold: "Pas",
    legend3bet: "3-bet",
    legendCall: "Sprawdzenie",
    legendMixedDefend: "Wysokość = częstotliwość (dwa kolory = strategia mieszana)",
    stat3bet: "3-bet %",
    statCall: "Sprawdzenie %",
    statTotal: "Łączna obrona",
    copy3bet: "Skopiuj zakres 3-betu",
    copyCall: "Skopiuj zakres sprawdzenia",
    sbNote:
      "Na SB przeciw otwarciu BTN grasz zasadniczo 3-bet albo pas. Nie masz pozycji, a BB dopiero podejmie decyzję — sprawdzenie łączy obie te niedogodności.",
    ipNote:
      "Nawet gdy masz pozycję, zakres otwarcia z wczesnej pozycji jest silny, a sprawdzenie naraża cię na squeeze ze strony blindów, które jeszcze nie zagrały. Obrona na pozycji jest więc wąska i oparta na 3-becie; sprawdzenia ograniczają się głównie do par i najlepszych rąk suited.",
    statPercent: "Otwarcie %",
    statCombos: "Combo otwarcia",
    statHands: "Ręce otwarcia",
    statMixed: "Ręce graniczne",
    copy: "Skopiuj tekst zakresu",
    copied: "✓ Skopiowano",
    sendOop: "① Przenieś do zakresu OOP",
    sendIp: "② Przenieś do zakresu IP",
    howTitle: "Jak czytać tabele",
    how1: "Na przekątnej od lewego górnego do prawego dolnego rogu są pary. Powyżej (po prawej) są ręce suited, a poniżej (po lewej) — offsuit.",
    how2: "Częściowo wypełnione pola oznaczają ręce graniczne, co do których źródła nie są zgodne. Wysokość wypełnienia pokazuje udział źródeł zalecających otwarcie, a nie wynik solvera.",
    how3: "Przyciski [① Przenieś do zakresu OOP] i [② Przenieś do zakresu IP] wczytują ten zakres do edytora w sekcji „Własny spot”. Spróbuj samodzielnie obliczyć grę postflop.",
    howDefend2:
      "Jeśli czerwony i zielony nie wypełniają całego pola, pozostała część oznacza pas. Dwa kolory w jednym polu oznaczają mieszanie 3-betów i sprawdzeń w pokazanych proporcjach.",
    howDefend3:
      "Wklej skopiowany zakres do pola ① lub ② w sekcji „Własny spot”, aby samodzielnie obliczyć grę postflop z tym zakresem obrony.",
    sourceTitle: "Jak powstały te tabele?",
    sourceBody: "Porównano ręka po ręce kilka ogólnodostępnych materiałów GTO i na tej podstawie ustalono wspólny zakres. Przy rękach granicznych, co do których źródła się różnią, podano udział źródeł zalecających otwarcie (75/50/25%). Zakresy BTN i SB porównano też z zakresami sprawdzonymi solverem, używanymi w sekcji „Przykłady” tej aplikacji.",
    sourceList:
      "Porównane źródła publiczne: nlh.poker · Preflop Wizard · HoldemPro · The Felt (about-poker.com) · BeyondGTO · ThinkGTO (obliczone częstotliwości BB vs SB) · GTO Gecko · RiverOdds (punkty odniesienia dla obrony) · blog GTO Wizard · FreeBetRange (zasady obrony IP i squeeze) · 888poker · Run It Once (częstotliwości przeciw 3-betom) + zakresy naszych przykładów (zebrane w sierpniu 2026)",
    phase2: "Będziemy dodawać kolejne zestawienia pozycji i sytuacje.",
  },

  th: {
    modeRfi: "เปิดด้วยการเพิ่มเ⁠ดิ⁠ม⁠พั⁠น (RFI)",
    modeDefend: "รับมือการเปิด (ป้องกัน)",
    mode3bet: "รับมือ 3-bet (หลังเปิด)",
    mode4bet: "รับมือ 4-bet (หลัง 3-bet)",
    intro4bet:
      "วิธีรับมือเมื่อ 3-bet แล้วถูก 4-bet กลับมา สีแดงคือ 5-bet (อ⁠อ⁠ล⁠อิ⁠น) สีเขียวคือคอล ส่วนที่เหลือคือหมอบ ความถี่คิดเฉพาะกรณีที่ 3-bet มาแล้ว มือที่ไม่เคย 3-bet จึงแสดงเป็นช่องว่าง แคชเกม 6-max, 100bb ขนาด 4-bet: BB 3-bet 11bb → 24bb · SB 3-bet 10bb → 22bb · ตำแหน่งท้าย (CO·BTN) 3-bet 7.5bb → 19bb · BB รับมือการเปิดจาก SB โดย 3-bet 9bb → 22bb",
    legend5bet: "5-bet (อ⁠อ⁠ล⁠อิ⁠น)",
    legendCond4bet: "ช่องว่าง = ไม่เคย 3-bet ตั้งแต่แรก",
    stat5bet: "5-bet %",
    statContinue4bet: "เล่นต่อ % (จากเรนจ์ 3-bet)",
    copy5bet: "คัดลอกเรนจ์ 5-bet",
    note4bet:
      "สถิติคิดเป็น % ของเรนจ์ 3-bet ที่ 100bb ขนาด 5-bet แทบจะมีเพียงอ⁠อ⁠ล⁠อิ⁠น โดยมือ value คือ AA·KK (บางครั้งคอลเพื่อดัก) ส่วน QQ·AK ผสม 5-bet เฉพาะเมื่อเจอ 4-bet จาก BTN·SB ที่มีบลัฟมาก และคอลเมื่อเจอเรนจ์ 4-bet แคบจาก CO·HJ·UTG (เมื่อเจอ 4-bet จาก UTG แม้แต่ KK ก็คอล) การคอลขึ้นอยู่กับ equity realization ไม่ใช่ pot odds: เมื่อได้เล่นทีหลัง (ผู้เล่นที่ 3-bet อยู่ BTN·CO) จะคอลกว้างขึ้นถึงมือระดับกลางอย่าง TT·AJs (เมื่อเจอ 4-bet จาก UTG เหลือเพียง JJ·TT) ส่วน BB ที่เจอ 4-bet จาก SB ซึ่งมีบลัฟมาก จะขยายถึง 99-66·ATs·KQs·AJo-ATo ผู้เล่นที่ 3-bet ที่ BB ซึ่งต้⁠อ⁠งเล่นก่อนจะคอลเพียง QQ·JJ·AK เมื่อเจอ 4-bet แคบจาก CO·HJ·UTG (แต่เมื่อเจอ 4-bet จาก BTN ที่มีบลัฟมาก จะขยายลงมาถึง TT-77·AJs-ATs·AQo) ต้⁠อ⁠งหมอบทุกมือหรือไม่? ไม่ใช่ เ⁠พ⁠ร⁠า⁠ะเรนจ์ 4-bet มีบลัฟอย่าง A5s-A4s ด้วย",
    how4bet2:
      "ห⁠า⁠กสีแดง + สีเขียวไม่เต็มช่อง ส่วนที่เหลือคือหมอบ ช่องที่มีทั้งสองสีจะผสม 5-bet กับคอล มือที่อยู่นอกเรนจ์ 3-bet จะไม่มาถึงสถานการณ์นี้ จึงแสดงเป็นช่องว่าง",
    intro3bet:
      "วิธีรับมือเมื่อเปิดด้วยการเพิ่มเ⁠ดิ⁠ม⁠พั⁠นแล้วถูก 3-bet สีแดงคือ 4-bet สีเขียวคือคอล ส่วนที่เหลือคือหมอบ ความถี่คิดเฉพาะกรณีที่เปิดมาแล้ว มือที่ไม่เคยเปิดจึงแสดงเป็นช่องว่าง แคชเกม 6-max, 100bb เปิด 2.5bb (SB เปิด 3bb); ขนาด 3-bet คือ 11bb จาก BB และ 10bb จาก SB (9bb เมื่อ BB เจอการเปิดจาก SB) และ 7.5bb จากตำแหน่งที่ได้เล่นหลังคุณ",
    legend4bet: "4-bet",
    legendCond: "ช่องว่าง = ไม่เคยเปิดตั้งแต่แรก",
    stat4bet: "4-bet %",
    statContinue: "เล่นต่อ % (จากเรนจ์เปิด)",
    copy4bet: "คัดลอกเรนจ์ 4-bet",
    note3bet:
      "สถิติคิดจากเรนจ์เปิดของคุณ ไม่ใช่จากทุกมือ มือ value ที่ใช้ 4-bet เน้น QQ+/AK (เมื่อ UTG เปิดจะเป็น AA-KK โดย QQ คอลเป็นหลัก) และผสมบลัฟเล็กน้อยอย่าง A5s-A4s (มากขึ้นเมื่อ SB เปิด รวมถึง offsuit broadway อย่าง AJo และ KQo) เรนจ์คอลประกอบด้วยคู่และ suited broadway เป็นหลัก เมื่อต้⁠อ⁠งเล่นก่อน เรนจ์จะแคบกว่าการเปิดจากตำแหน่งเดียวกันแล้วได้เล่นทีหลัง เมื่อ UTG เปิด มักไม่คอลด้วย connectors (มี T9s บางส่วน และ 98s เล็กน้อยเมื่อเจอ 3-bet จาก BTN) แต่ตำแหน่งอื่⁠นจะผสมมือเหล่านี้ในเรนจ์คอลมากขึ้น",
    squeezeNote:
      "Squeeze คือ 3-bet เมื่อมีทั้งผู้เปิดและผู้คอลอยู่ในพอตแล้ว (ที่นี่ประมาณ 11–12bb) การมีผู้คอลอยู่ด้วยทำให้เรนจ์ป้องกันโดยรวมแคบกว่าการเล่น heads-up และทำให้ 3-bet เน้น value มากขึ้น ส่วน overcall จะเน้นมือ suited ที่เชื่อมโยงกันและมีโอกาสเป็นนัทเมื่อเล่น multiway",
    how3bet2:
      "ห⁠า⁠กสีแดง + สีเขียวไม่เต็มช่อง ส่วนที่เหลือคือหมอบ ช่องที่มีทั้งสองสีจะผสม 4-bet กับคอล มือที่อยู่นอกเรนจ์เปิดจะไม่มาถึงสถานการณ์นี้ จึงแสดงเป็นช่องว่าง",
    intro: "เรนจ์เปิดตามตำแหน่ง (RFI) เมื่อทุกคนก่อนหน้าหมอบ ควรเพิ่มเ⁠ดิ⁠ม⁠พั⁠นด้วยมือใดบ้าง? อ้างอิงแคชเกม 6-max, 100bb เปิด 2.5bb ช่องที่เติมสีไม่เต็มคือมือก้ำกึ่งที่แหล่งข้อมูลสาธารณะให้คำแนะนำเรื่องการเปิดต่างกัน (ความสูงของสี = สัดส่วนแหล่งข้อมูลที่แนะนำให้เปิด)",
    provenanceNote: "สังเคราะห์จากแหล่งข้อมูลสาธารณะและอนุมานเพิ่มเติมภายใน ไม่ใช่ผลคำนวณจาก Solver ดู “ตารางนี้สร้างขึ้นอ⁠ย่⁠า⁠ง⁠ไ⁠ร?” ด้านล่าง",
    introDefend:
      "วิธีรับมือเมื่อมีผู้เปิดด้วยการเพิ่มเ⁠ดิ⁠ม⁠พั⁠นก่อนคุณ ในคู่ตำแหน่งที่พบบ่อย สีแดงคือ 3-bet สีเขียวคือคอล และความสูงของสีรวมกันคือความถี่ป้องกันทั้งหมด แคชเกม 6-max, 100bb เปิด 2.5bb (SB เปิด 3bb)",
    legendOpen: "เปิดด้วยการเพิ่มเ⁠ดิ⁠ม⁠พั⁠น (100%)",
    legendMixed: "มือก้ำกึ่ง (สี = สัดส่วนแหล่งข้อมูลที่แนะนำให้เปิด)",
    legendFold: "การหมอบ",
    legend3bet: "3-bet",
    legendCall: "การคอล",
    legendMixedDefend: "ความสูงของสี = ความถี่ (ช่องสองสีใช้กลยุทธ์ผสม)",
    stat3bet: "3-bet %",
    statCall: "การคอล %",
    statTotal: "ป้องกันรวม",
    copy3bet: "คัดลอกเรนจ์ 3-bet",
    copyCall: "คัดลอกเรนจ์คอล",
    sbNote:
      "เมื่ออยู่ SB แล้วเจอ BTN เปิด โดยหลักจะเลือก 3-bet หรือหมอบ เ⁠พ⁠ร⁠า⁠ะคุณต้⁠อ⁠งเล่นก่อนและยังมี BB รอเล่นอยู่ การคอลจึงทำให้เสียเปรียบทั้งสองด้านพร้อมกัน",
    ipNote:
      "แม้ได้เล่นทีหลัง เรนจ์เปิดจากตำแหน่งต้นก็ยังแข็งแกร่ง และการคอลเสี่ยงเจอ squeeze จากบ⁠ล⁠า⁠ย⁠ด์ที่ยังไม่ได้เล่น เรนจ์ป้องกันเมื่อได้เล่นทีหลังจึงแคบและเน้น 3-bet โดยส่วนใหญ่จะคอลเฉพาะคู่และมือ suited ชั้นนำ",
    statPercent: "เปิด %",
    statCombos: "ค⁠อ⁠ม⁠โ⁠บที่เปิด",
    statHands: "ชนิดมือที่เปิด",
    statMixed: "มือก้ำกึ่ง",
    copy: "คัดลอกข้อความเรนจ์",
    copied: "✓ คัดลอกแล้ว",
    sendOop: "① ส่งไปยังเรนจ์ OOP",
    sendIp: "② ส่งไปยังเรนจ์ IP",
    howTitle: "วิธีอ่านตาราง",
    how1: "แนวทแยงจากมุมซ้ายบนไปขวาล่างคือคู่ ช่องด้านบน (ขวา) คือ suited และด้านล่าง (ซ้าย) คือ offsuit",
    how2: "ช่องที่เติมสีไม่เต็มคือมือก้ำกึ่งที่แหล่งข้อมูลให้คำแนะนำเรื่องการเปิดต่างกัน ความสูงของสีแสดงสัดส่วนแหล่งข้อมูลที่แนะนำให้เปิด ไม่ใช่ผลคำนวณจาก Solver",
    how3: "ปุ่ม “① ส่งไปยังเรนจ์ OOP” และ “② ส่งไปยังเรนจ์ IP” จะนำเรนจ์นี้ไปใส่ในตัวแก้ไขเรนจ์ของ “Spot กำหนดเอง” ลองคำนวณการเล่นหลังฟลอปด้วยตัวเองได้",
    howDefend2:
      "ห⁠า⁠กสีแดง + สีเขียวไม่เต็มช่อง ส่วนที่เหลือคือหมอบ ช่องที่มีทั้งสองสีจะผสม 3-bet กับคอลตามสัดส่วนนั้น",
    howDefend3:
      "วางเรนจ์ที่คัดลอกลงในช่องเรนจ์ (① / ②) ของ “Spot กำหนดเอง” เพื่อคำนวณการเล่นหลังฟลอปด้วยเรนจ์ป้องกันนี้",
    sourceTitle: "ตารางนี้สร้างขึ้นอ⁠ย่⁠า⁠ง⁠ไ⁠ร?",
    sourceBody: "เราเทียบแหล่งข้อมูล GTO ที่เผยแพร่ฟรีหลายแห่งทีละมือ เพื่อสังเคราะห์เรนจ์จากข้อสรุปร่วม มือก้ำกึ่งที่แ⁠ต่⁠ล⁠ะแหล่งเห็นต่างกันจะแสดงสัดส่วนแหล่งข้อมูลที่แนะนำให้เปิด (75/50/25%) สำหรับ BTN และ SB ยังได้เทียบกับเรนจ์ที่ตรวจสอบด้วย Solver ซึ่งใช้ในสถานการณ์สำหรับศึกษาของแอปนี้ด้วย",
    sourceList:
      "แหล่งข้อมูลสาธารณะที่ใช้เทียบ: nlh.poker · Preflop Wizard · HoldemPro · The Felt (about-poker.com) · BeyondGTO · ThinkGTO (ความถี่ที่คำนวณไว้สำหรับ BB เทียบ SB) · GTO Gecko · RiverOdds (หลักอ้างอิงเรนจ์ป้องกัน) · GTO Wizard blog · FreeBetRange (หลักการป้องกันเมื่ออยู่ IP และ squeeze) · 888poker · Run It Once (ความถี่รับมือ 3-bet) + เรนจ์สถานการณ์สำหรับศึกษาของเราเอง (รวบรวมเมื่อ 08/2026)",
    phase2: "เราจะเพิ่มคู่ตำแหน่งและสถานการณ์อื่⁠น ๆ ต่อไป",
  },
  uk: {
    modeRfi: "Відкриття (RFI)",
    modeDefend: "Проти відкриття (захист)",
    mode3bet: "Проти 3-бету (після відкриття)",
    mode4bet: "Проти 4-бету (після 3-бету)",
    intro4bet:
      "Як відповідати на 4-бет після твого 3-бету: червоний — 5-бет (олл-ін), зелений — кол, решта — фолд. Частоти умовні: їхня база — твій діапазон 3-бету, тому руки, з якими ти ніколи не робиш 3-бет, залишаються порожніми. Кеш-гра 6-max, 100bb. Розміри 4-бету: після 3-бету BB 11bb → 24bb · після 3-бету SB 10bb → 22bb · після 3-бету пізніх позицій (CO·BTN) 7,5bb → 19bb · після 3-бету BB 9bb проти відкриття SB → 22bb.",
    legend5bet: "5-бет (олл-ін)",
    legendCond4bet: "Порожньо = рука не входить до діапазону 3-бету",
    stat5bet: "5-бет %",
    statContinue4bet: "Продовження гри % (від 3-бетів)",
    copy5bet: "Копіювати діапазон 5-бету",
    note4bet:
      "Статистика показує частки твого діапазону 3-бету. За стека 100bb для 5-бету фактично є один розмір — олл-ін. Основні руки для велью — AA·KK (іноді вони роблять кол, щоб приховати силу). QQ·AK додають 5-бети лише проти насичених блефами 4-бетів BTN·SB, а проти вузьких 4-бетів CO·HJ·UTG роблять кол (проти 4-бету UTG навіть KK робить кол). Діапазон колу визначає реалізація еквіті, а не лише шанси банку: у позиції (3-беттор BTN·CO) до колів додаються середні руки на кшталт TT·AJs (проти 4-бету UTG — лише JJ·TT). У ситуації BB проти SB, де в 4-беті SB багато блефів, діапазон ще ширший: 99-66·ATs·KQs·AJo-ATo. Без позиції 3-беттор BB обмежується QQ·JJ·AK проти вузьких 4-бетів CO·HJ·UTG (проти насиченого блефами 4-бету BTN — аж до TT-77·AJs-ATs·AQo). Скинути все? Ні: діапазон 4-бету містить і блефи, як-от A5s-A4s.",
    how4bet2:
      "Якщо червона й зелена частини не заповнюють клітинку, решта припадає на фолд. Два кольори в клітинці означають змішування 5-бету й колу. Руки поза діапазоном 3-бету не потрапляють у цей спот, тому їхні клітинки порожні.",
    intro3bet:
      "Як відповідати на 3-бет після твого відкриття рейзом: червоний — 4-бет, зелений — кол, решта — фолд. Частоти умовні: їхня база — твій діапазон відкриття, тому руки, з якими ти ніколи не відкриваєшся, залишаються порожніми. Кеш-гра 6-max, 100bb, відкриття 2,5bb (3bb для SB). Розміри 3-бету: BB — 11bb, SB — 10bb (BB проти відкриття SB — 9bb), позиції позаду тебе — 7,5bb.",
    legend4bet: "4-бет",
    legendCond: "Порожньо = рука не входить до діапазону відкриття",
    stat4bet: "4-бет %",
    statContinue: "Продовження гри % (від відкриттів)",
    copy4bet: "Копіювати діапазон 4-бету",
    note3bet:
      "Статистика показує частки діапазону відкриття, а не всіх рук. Основа 4-бету на велью — QQ+/AK (для відкриття UTG — AA-KK, тоді як QQ переважно робить кол), із домішкою блефів на кшталт A5s-A4s. Після відкриття SB блефів більше, зокрема різномасні бродвейні руки AJo й KQo. Основу діапазону колу становлять пари та одномасні бродвейні руки. Без позиції він вужчий, ніж діапазон того самого гравця в позиції. Після відкриття UTG конектори рідко роблять кол (деякі T9s і трохи 98s проти 3-бету BTN); з інших позицій їх частіше додають до колів.",
    squeezeNote:
      "Сквіз — це 3-бет, коли в банку вже є гравець, який відкрився рейзом, і колер (тут розмір приблизно 11–12bb). Через колера загальний захист стає вужчим, ніж у грі вдвох, а в 3-беті зростає частка велью. Для оверколу краще підходять одномасні зв’язні руки, здатні зібрати натс у банку з кількома гравцями.",
    how3bet2:
      "Якщо червона й зелена частини не заповнюють клітинку, решта припадає на фолд. Два кольори в клітинці означають змішування 4-бету й колу. Руки поза діапазоном відкриття не потрапляють у цей спот, тому їхні клітинки порожні.",
    intro: "Діапазони відкриття за позиціями (RFI): з якими руками робити рейз, коли всі перед тобою скинули карти? Основа — кеш-гра 6-max, 100bb, відкриття 2,5bb. Частково заповнені клітинки позначають прикордонні руки: публічні джерела розходяться щодо того, чи відкриватися з ними (висота заповнення = частка джерел на користь відкриття).",
    provenanceNote: "Узгодження публічних джерел і наші похідні оцінки. Це не результати солвера. Докладніше — нижче, у розділі «Як побудовано цей чарт?».",
    introDefend:
      "Як відповідати, коли хтось відкривається рейзом перед тобою: найпоширеніші поєднання позицій. Червоний — 3-бет, зелений — кол, а сумарна висота заповнення — загальна частота захисту. Кеш-гра 6-max, 100bb, відкриття 2,5bb (3bb для SB).",
    legendOpen: "Відкриття (100%)",
    legendMixed: "Прикордонні руки (заповнення = частка джерел на користь відкриття)",
    legendFold: "Фолд",
    legend3bet: "3-бет",
    legendCall: "Кол",
    legendMixedDefend: "Висота заповнення = частота (два кольори = змішана стратегія)",
    stat3bet: "3-бет %",
    statCall: "Кол %",
    statTotal: "Загальний захист",
    copy3bet: "Копіювати діапазон 3-бету",
    copyCall: "Копіювати діапазон колу",
    sbNote:
      "На SB проти відкриття BTN ти переважно обираєш між 3-бетом і фолдом: граєш без позиції, а BB ще має діяти. Кол залишає тобі обидва недоліки одночасно.",
    ipNote:
      "Навіть якщо ти в позиції, діапазон відкриття з ранньої позиції сильний, а кол створює ризик сквізу від блайндів, які ще не діяли. Тому захист у позиції вузький і зосереджений на 3-бетах; діапазон колу здебільшого обмежується парами й найсильнішими одномасними руками.",
    statPercent: "Відкриття %",
    statCombos: "Комбо для відкриття",
    statHands: "Руки для відкриття",
    statMixed: "Прикордонні руки",
    copy: "Копіювати діапазон",
    copied: "✓ Скопійовано",
    sendOop: "① Передати в діапазон OOP",
    sendIp: "② Передати в діапазон IP",
    howTitle: "Як читати чарт",
    how1: "Діагональ від лівого верхнього кута до правого нижнього — пари. Вище неї (праворуч) — одномасні руки, нижче (ліворуч) — різномасні.",
    how2: "Частково заповнені клітинки позначають прикордонні руки: джерела розходяться щодо того, чи відкриватися з ними. Висота заповнення — це частка джерел на користь відкриття, а не результат солвера.",
    how3: "Кнопки «① Передати в діапазон OOP» і «② Передати в діапазон IP» завантажують цей діапазон у редактор розділу «Власний розрахунок». Спробуй самостійно обчислити гру на постфлопі.",
    howDefend2:
      "Якщо червона й зелена частини не заповнюють усю клітинку, решта припадає на фолд. Два кольори означають змішування 3-бету й колу у вказаних пропорціях.",
    howDefend3:
      "Встав скопійований діапазон у поля ① / ② розділу «Власний розрахунок», щоб самостійно обчислити гру на постфлопі з цим діапазоном захисту.",
    sourceTitle: "Як побудовано цей чарт?",
    sourceBody: "Ми зіставили кілька відкритих ресурсів про GTO для кожної руки й побудували узгоджений діапазон. Прикордонні руки, щодо яких джерела розходяться, позначено часткою джерел на користь відкриття (75/50/25%). BTN і SB також звірили з перевіреними солвером діапазонами, які використовуються в розділі «Навчальні споти».",
    sourceList:
      "Зіставлені публічні джерела: nlh.poker · Preflop Wizard · HoldemPro · The Felt (about-poker.com) · BeyondGTO · ThinkGTO (обчислені частоти BB проти SB) · GTO Gecko · RiverOdds (опорні значення захисту) · блог GTO Wizard · FreeBetRange (принципи захисту IP і сквізу) · 888poker · Run It Once (частоти проти 3-бету) + власні діапазони навчальних спотів (зібрано в серпні 2026 р.)",
    phase2: "Поступово додаватимемо нові поєднання позицій і ситуації.",
  },
} as const;

type ModeKey = "rfi" | "defend" | "vs3bet" | "vs4bet";

/**
 * 모드 서술자 — 모드마다 다른 것을 전부 여기 데이터로 모은다.
 * 템플릿에는 `mode === "..."` 분기가 없다. 모드를 추가할 때는 이 배열에 항목 하나를 더한다.
 *  - dual  : 격자가 두 겹(레이즈 빨강 + 콜 초록)인가. false면 단색 한 겹(오픈 빈도).
 *  - single/raise/call : 격자 데이터. dual이면 raise·call, 아니면 single을 쓴다.
 *  - testid: 검증 스크립트(preflop-verify.js)가 잡는 지점 — 바꾸면 검증이 깨진다.
 */
type ChartMode = {
  key: ModeKey;
  label: string;
  intro: string;
  dual: boolean;
  tabs: {
    key: string;
    label: string;
    percent: string;
    active: boolean;
    select: () => void;
  }[];
  legendRaise: string;
  legendNote: string;
  single: number[] | null;
  raise: number[] | null;
  call: number[] | null;
  stats: { label: string; value: string; testid?: string }[];
  note: string;
  actions: {
    key: string;
    label: string;
    cls: string;
    disabled: boolean;
    run: () => void;
  }[];
  how: string[];
};

export default defineComponent({
  setup() {
    const store = useStore();
    const L = computed(() => M[i18n.locale]);
    // vi combo counts already contain a localized thousands separator.
    const isVi = computed(() => i18n.locale === "vi");
    const isTr = computed(() => i18n.locale === "tr");
    const isRu = computed(() => i18n.locale === "ru");
    const isAr = computed(() => i18n.locale === "ar");
    const isIt = computed(() => i18n.locale === "it");
    const isPl = computed(() => i18n.locale === "pl");
    const isTh = computed(() => i18n.locale === "th");
    const isUk = computed(() => i18n.locale === "uk");

    // 단독 빌드의 설치 배너 «써봤다» 조건 (트레이너 빌드에서는 아무 일도 안 한다)
    noteToolUsed();

    const mode = ref<ModeKey>("rfi");
    const selected = ref<Position>("UTG");
    const selectedScenario = ref<ScenarioId>("bb-vs-btn");
    const selectedVs3bet = ref<Vs3BetId>("btn-vs-bb-3bet");
    const selectedVs4bet = ref<Vs4BetId>("bb-vs-btn-4bet");
    const copied = ref(false);
    const copiedAction = ref<"" | "threeBet" | "fourBet" | "fiveBet" | "call">("");

    const grid = computed(() => gridFor(selected.value));
    const stats = computed(() => statsFor(selected.value));
    const defendGrids = computed(() => defendGridsFor(selectedScenario.value));
    const defendStats = computed(() => defendStatsFor(selectedScenario.value));
    const vs3Grids = computed(() => vs3betGridsFor(selectedVs3bet.value));
    const vs3betStats = computed(() => vs3betStatsFor(selectedVs3bet.value));
    const vs4Grids = computed(() => vs4betGridsFor(selectedVs4bet.value));
    const vs4betStats = computed(() => vs4betStatsFor(selectedVs4bet.value));

    const percentOf = (pos: Position) => statsFor(pos).percent.toFixed(1);
    const defendPercentOf = (id: ScenarioId) =>
      defendStatsFor(id).totalPercent.toFixed(1);
    const vs3betPercentOf = (id: Vs3BetId) =>
      vs3betStatsFor(id).continuePercent.toFixed(1);
    const vs4betPercentOf = (id: Vs4BetId) =>
      vs4betStatsFor(id).continuePercent.toFixed(1);

    // IP 수비 조합(BTN·CO가 히어로) — 3벳 중심으로 좁은 이유를 안내
    const isIpScenario = computed(
      () =>
        selectedScenario.value.startsWith("btn-") ||
        selectedScenario.value.startsWith("co-")
    );
    const isSqueezeScenario = computed(() =>
      selectedScenario.value.startsWith("sq-")
    );
    // 콜 레인지가 아예 없는 조합(SB 계열) — 복사 버튼 비활성
    const callEmpty = computed(() =>
      defendGrids.value.call.every((f) => f === 0)
    );

    // 수비 모드의 안내문. 원본 템플릿의 v-if 순서를 그대로 유지한다 — 세 조건은 서로
    // 배타적이지만, 리팩터가 «동작 무변경»임을 눈으로 확인할 수 있게 순서를 보존.
    const defendNote = (t: {
      sbNote: string;
      squeezeNote: string;
      ipNote: string;
    }) => {
      if (selectedScenario.value === "sb-vs-btn") return t.sbNote;
      if (isSqueezeScenario.value) return t.squeezeNote;
      if (isIpScenario.value) return t.ipNote;
      return "";
    };

    const writeClipboard = async (text: string) => {
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        // clipboard API를 못 쓰는 환경 폴백
        const ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }
    };

    const copyRange = async () => {
      await writeClipboard(rangeTextFor(selected.value));
      copied.value = true;
      setTimeout(() => (copied.value = false), 1500);
    };

    const copyDefend = async (action: "threeBet" | "call") => {
      await writeClipboard(defendRangeTextFor(selectedScenario.value, action));
      copiedAction.value = action;
      setTimeout(() => (copiedAction.value = ""), 1500);
    };

    const copyVs3bet = async (action: "fourBet" | "call") => {
      // 솔버 입력용이라 앞선 오픈 빈도를 곱한 도달 레인지를 복사한다(표는 조건부 그대로)
      await writeClipboard(vs3betReachTextFor(selectedVs3bet.value, action));
      copiedAction.value = action;
      setTimeout(() => (copiedAction.value = ""), 1500);
    };

    const copyVs4bet = async (action: "fiveBet" | "call") => {
      await writeClipboard(vs4betReachTextFor(selectedVs4bet.value, action));
      copiedAction.value = action;
      setTimeout(() => (copiedAction.value = ""), 1500);
    };

    // 레인지를 커스텀 스팟 에디터로 — RangeEditor가 watch로 받아 적용한다
    const sendToEditor = (player: 0 | 1) => {
      store.pendingRangeText[player] = rangeTextFor(selected.value);
      store.sideView = player === 0 ? "oop-range" : "ip-range";
    };

    const modes = computed<ChartMode[]>(() => {
      const t = L.value;
      const s = stats.value;
      const d = defendStats.value;
      const v = vs3betStats.value;
      const v4 = vs4betStats.value;
      return [
        {
          key: "rfi",
          label: t.modeRfi,
          intro: t.intro,
          dual: false,
          tabs: POSITIONS.map((pos) => ({
            key: pos,
            label: pos,
            percent: percentOf(pos),
            active: selected.value === pos,
            select: () => (selected.value = pos),
          })),
          legendRaise: "",
          legendNote: "",
          single: grid.value,
          raise: null,
          call: null,
          stats: [
            {
              label: t.statPercent,
              value: pctText(percentOf(selected.value)),
              testid: "preflop-percent",
            },
            // tr만 천 단위 마침표(확정표 §2 — 1.326) · 다른 언어 출력은 그대로
            { label: t.statCombos, value: `${i18n.locale === "ru" ? Math.round(s.combos).toLocaleString("ru-RU") : i18n.locale === "ar" ? Math.round(s.combos).toLocaleString("en-US") : i18n.locale === "pl" ? Math.round(s.combos).toLocaleString("pl-PL", { useGrouping: true }) : i18n.locale === "it" ? Math.round(s.combos).toLocaleString("it-IT", { useGrouping: true }) : i18n.locale === "th" ? Math.round(s.combos).toLocaleString("th-TH-u-ca-gregory-nu-latn") : i18n.locale === "uk" ? Math.round(s.combos).toLocaleString("uk-UA") : Math.round(s.combos)} / ${i18n.locale === "ru" || i18n.locale === "pl" || i18n.locale === "uk" ? "1\u00a0326" : i18n.locale === "ar" || i18n.locale === "th" ? "1,326" : i18n.locale === "tr" || i18n.locale === "vi" || i18n.locale === "it" ? "1.326" : "1326"}` },
            { label: t.statHands, value: `${s.hands} / 169` },
            { label: t.statMixed, value: String(s.mixedHands) },
          ],
          note: "",
          actions: [
            {
              key: "copy",
              label: copied.value ? t.copied : t.copy,
              cls: "button-base button-blue",
              disabled: false,
              run: copyRange,
            },
            {
              key: "sendOop",
              label: t.sendOop,
              cls: "button-base bg-neutral-700 hover:bg-neutral-600",
              disabled: false,
              run: () => sendToEditor(0),
            },
            {
              key: "sendIp",
              label: t.sendIp,
              cls: "button-base bg-neutral-700 hover:bg-neutral-600",
              disabled: false,
              run: () => sendToEditor(1),
            },
          ],
          how: [t.how1, t.how2, t.how3],
        },
        {
          key: "defend",
          label: t.modeDefend,
          intro: t.introDefend,
          dual: true,
          tabs: SCENARIOS.map((sc) => ({
            key: sc.id,
            label: `${sc.hero} vs ${sc.villain}`,
            percent: defendPercentOf(sc.id),
            active: selectedScenario.value === sc.id,
            select: () => (selectedScenario.value = sc.id),
          })),
          legendRaise: t.legend3bet,
          legendNote: t.legendMixedDefend,
          single: null,
          raise: defendGrids.value.threeBet,
          call: defendGrids.value.call,
          stats: [
            {
              label: t.stat3bet,
              value: pctText(d.threeBetPercent.toFixed(1)),
              testid: "preflop-3bet",
            },
            { label: t.statCall, value: pctText(d.callPercent.toFixed(1)) },
            {
              label: t.statTotal,
              value: pctText(d.totalPercent.toFixed(1)),
              testid: "preflop-percent",
            },
            { label: t.statMixed, value: String(d.mixedHands) },
          ],
          note: defendNote(t),
          actions: [
            {
              key: "copy3bet",
              label: copiedAction.value === "threeBet" ? t.copied : t.copy3bet,
              cls: "button-base button-red",
              disabled: false,
              run: () => copyDefend("threeBet"),
            },
            {
              key: "copyCall",
              label: copiedAction.value === "call" ? t.copied : t.copyCall,
              cls: "button-base button-green",
              disabled: callEmpty.value,
              run: () => copyDefend("call"),
            },
          ],
          how: [t.how1, t.howDefend2, t.howDefend3],
        },
        {
          key: "vs3bet",
          label: t.mode3bet,
          intro: t.intro3bet,
          dual: true,
          tabs: VS3BET_SCENARIOS.map((sc) => ({
            key: sc.id,
            label: `${sc.hero} vs ${sc.villain}`,
            percent: vs3betPercentOf(sc.id),
            active: selectedVs3bet.value === sc.id,
            select: () => (selectedVs3bet.value = sc.id),
          })),
          legendRaise: t.legend4bet,
          legendNote: t.legendCond,
          single: null,
          raise: vs3Grids.value.fourBet,
          call: vs3Grids.value.call,
          stats: [
            {
              label: t.stat4bet,
              value: pctText(v.fourBetPercent.toFixed(1)),
              testid: "preflop-4bet",
            },
            { label: t.statCall, value: pctText(v.callPercent.toFixed(1)) },
            {
              label: t.statContinue,
              value: pctText(v.continuePercent.toFixed(1)),
              testid: "preflop-continue",
            },
            { label: t.statMixed, value: String(v.mixedHands) },
          ],
          note: t.note3bet,
          actions: [
            {
              key: "copy4bet",
              label: copiedAction.value === "fourBet" ? t.copied : t.copy4bet,
              cls: "button-base button-red",
              disabled: false,
              run: () => copyVs3bet("fourBet"),
            },
            {
              key: "copyCall",
              label: copiedAction.value === "call" ? t.copied : t.copyCall,
              cls: "button-base button-green",
              disabled: false,
              run: () => copyVs3bet("call"),
            },
          ],
          how: [t.how1, t.how3bet2, t.howDefend3],
        },
        {
          key: "vs4bet",
          label: t.mode4bet,
          intro: t.intro4bet,
          dual: true,
          tabs: VS4BET_SCENARIOS.map((sc) => ({
            key: sc.id,
            label: `${sc.hero} vs ${sc.villain}`,
            percent: vs4betPercentOf(sc.id),
            active: selectedVs4bet.value === sc.id,
            select: () => (selectedVs4bet.value = sc.id),
          })),
          legendRaise: t.legend5bet,
          legendNote: t.legendCond4bet,
          single: null,
          raise: vs4Grids.value.fiveBet,
          call: vs4Grids.value.call,
          stats: [
            {
              label: t.stat5bet,
              value: pctText(v4.fiveBetPercent.toFixed(1)),
              testid: "preflop-5bet",
            },
            { label: t.statCall, value: pctText(v4.callPercent.toFixed(1)) },
            {
              label: t.statContinue4bet,
              value: pctText(v4.continuePercent.toFixed(1)),
              testid: "preflop-continue",
            },
            { label: t.statMixed, value: String(v4.mixedHands) },
          ],
          note: t.note4bet,
          actions: [
            {
              key: "copy5bet",
              label: copiedAction.value === "fiveBet" ? t.copied : t.copy5bet,
              cls: "button-base button-red",
              disabled: false,
              run: () => copyVs4bet("fiveBet"),
            },
            {
              key: "copyCall",
              label: copiedAction.value === "call" ? t.copied : t.copyCall,
              cls: "button-base button-green",
              disabled: false,
              run: () => copyVs4bet("call"),
            },
          ],
          how: [t.how1, t.how4bet2, t.howDefend3],
        },
      ];
    });

    const active = computed(
      () => modes.value.find((m) => m.key === mode.value) as ChartMode
    );

    // 이용 기록: 고른 상황(mode)·탭(자리 또는 조합 id)이 바뀔 때마다 한 줄 · 버튼은 코드의 키로
    const tabKey = computed(() =>
      mode.value === "rfi"
        ? selected.value
        : mode.value === "defend"
        ? selectedScenario.value
        : mode.value === "vs3bet"
        ? selectedVs3bet.value
        : selectedVs4bet.value
    );
    trackChartView(mode.value, tabKey.value, true);
    watch([mode, tabKey], ([m, t], [pm, pt]) => {
      if (m !== pm || t !== pt) trackChartView(m, t);
    });
    const runAction = (a: ChartMode["actions"][number]) => {
      trackChartAction(a.key);
      a.run();
    };

    // RangeEditor·RangeMiniViewer와 같은 격자 관례
    const cellAt = (row: number, col: number) => 13 * (row - 1) + col - 1;
    const cellFreq = (row: number, col: number) =>
      active.value.single?.[cellAt(row, col)] ?? 0;
    const cellRaise = (row: number, col: number) =>
      active.value.raise?.[cellAt(row, col)] ?? 0;
    const cellCall = (row: number, col: number) =>
      active.value.call?.[cellAt(row, col)] ?? 0;
    const cellActive = (row: number, col: number) =>
      active.value.dual
        ? cellRaise(row, col) + cellCall(row, col) > 0
        : cellFreq(row, col) > 0;

    const cellLabel = (row: number, col: number) => {
      const r1 = 13 - Math.min(row, col);
      const r2 = 13 - Math.max(row, col);
      return ranks[r1] + ranks[r2] + ["s", "", "o"][Math.sign(row - col) + 1];
    };

    const modeStyle = (value: ModeKey) =>
      "px-3 py-1 rounded-lg text-sm font-semibold transition-colors " +
      (mode.value === value
        ? "bg-neutral-700 text-white"
        : "bg-neutral-800 text-neutral-400 hover:bg-neutral-700");

    return {
      yellow500,
      red500,
      green500,
      mode,
      modes,
      active,
      modeStyle,
      runAction,
      cellFreq,
      cellRaise,
      cellCall,
      cellActive,
      cellLabel,
      isIt,
      isPl,
      isTh,
      isUk,
      isVi,
      isTr,
      isRu,
      isAr,
      L,
    };
  },
});
</script>

<style scoped>
:global(html[dir="rtl"] .preflop-page button > span[dir="ltr"].ms-1){ margin-left: 0; margin-right: 0.25rem; }
.preflop-page {
  font-variant-numeric: tabular-nums;
}
.preflop-mode.bg-neutral-700 {
  @apply bg-brand/10 text-brand;
  box-shadow: inset 0 -2px 0 rgb(var(--c-brand));
}
.button-green {
  @apply bg-brand text-brand-ink hover:bg-brand-hover active:bg-brand-hover disabled:bg-brand;
}
</style>
