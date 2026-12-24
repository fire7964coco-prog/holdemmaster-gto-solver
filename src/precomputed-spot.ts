/*
 * 직접 계산하려는 상황이 플랍 조회(/study/ 앱 · 사전 계산 0.3%)에 이미 있는가 (MB-636 ④ · 2026-11-23)
 *
 * 맞다고 보는 조건 = 사전 계산 도구(precompute3 main.rs)가 푼 트리와 «같은 문제»일 때만:
 * - 레인지·팟·스택이 «자리로 채우기»(SpotPicker)의 SRP 상황과 같다 — 레인지는 RangeEditor와 같은
 *   RangeManager 정규화 글자로 비교한다(store.rangeText = RangeEditor의 to_string 미러).
 * - 그 상황이 플랍 조회에 있다(아래 목록 = study-app hand-review-data.ts readyScenarios의 SRP 9개 · 회원 전용 아님).
 * - 보드가 플랍 3장 · 레이크 0 · 동크 없음 · 편집한 줄 없음 · 벳 크기 12칸 = SPOT_BET_SIZES ·
 *   올인 기준 150/20/10(main.rs add_allin 1.5 · force 0.2 · merging 0.1).
 * 하나라도 다르면 결과가 달라지므로 안내하지 않는다.
 */
import { RangeManager } from "../pkg/range/range";
import { SRP_SPOTS, SPOT_BET_SIZES, SrpSpot } from "./preflop-spots";
import { buildFlopStudyLink } from "./flop-study-model";
import { PRESETS, Preset } from "./presets";
import { parseCardString } from "./utils";

/** «비슷한 판» 안내(matchNearPrecomputedSpot) 출시 스위치 — 20언어 문구 검수장 판정 뒤 켠다 */
export const PRECOMPUTED_NEAR_LAUNCHED = true;

export const FLOP_STUDY_SRP_IDS: readonly string[] = [
  "srp-btn-bb", "srp-sb-bb", "srp-co-bb", "srp-hj-bb", "srp-utg-bb",
  "srp-co-btn", "srp-hj-btn", "srp-utg-btn", "srp-hj-co",
];

const BET_FIELDS = [
  "oopFlopBet", "oopFlopRaise", "oopTurnBet", "oopTurnRaise", "oopRiverBet", "oopRiverRaise",
  "ipFlopBet", "ipFlopRaise", "ipTurnBet", "ipTurnRaise", "ipRiverBet", "ipRiverRaise",
] as const;

type BetField = typeof BET_FIELDS[number];

export type PrecomputedConfig = {
  [K in BetField]: string;
} & {
  board: number[];
  startingPot: number;
  effectiveStack: number;
  rakePercent: number;
  rakeCap: number;
  donkOption: boolean;
  oopTurnDonk: string;
  oopRiverDonk: string;
  addAllInThreshold: number;
  forceAllInThreshold: number;
  mergingThreshold: number;
  addedLines: string;
  removedLines: string;
};

const betDefault = (field: BetField) =>
  field.endsWith("Raise") ? SPOT_BET_SIZES.raise : field.includes("Flop") ? SPOT_BET_SIZES.flopBet : SPOT_BET_SIZES.laterBet;

const sameSizes = (value: string, expected: string) =>
  value.split(",").map((s) => s.trim()).filter(Boolean).join(",") === expected;

let normalized: Map<string, [string, string]> | null = null;
const normalizedRanges = () => {
  if (normalized) return normalized;
  normalized = new Map();
  const manager = RangeManager.new();
  const norm = (text: string) => (manager.from_string(text) ? null : manager.to_string());
  for (const spot of SRP_SPOTS) {
    if (!FLOP_STUDY_SRP_IDS.includes(spot.id)) continue;
    const oop = norm(spot.oopRange);
    const ip = norm(spot.ipRange);
    if (oop !== null && ip !== null) normalized.set(spot.id, [oop, ip]);
  }
  manager.free?.();
  return normalized;
};

/** 레인지·팟·스택이 그 SRP 상황과 같고 보드가 플랍 3장이면 그 상황 — 벳 크기·레이크·올인 기준·동크·편집 줄은 안 본다 */
const sameSpot = (config: PrecomputedConfig, rangeText: readonly [string, string] | string[]): SrpSpot | null => {
  if (config.board.length !== 3 || new Set(config.board).size !== 3) return null;
  if (!rangeText[0] || !rangeText[1]) return null;
  const ranges = normalizedRanges();
  for (const spot of SRP_SPOTS) {
    const expected = ranges.get(spot.id);
    if (!expected) continue;
    if (
      config.startingPot === spot.startingPot &&
      config.effectiveStack === spot.effectiveStack &&
      rangeText[0] === expected[0] &&
      rangeText[1] === expected[1]
    ) {
      return spot;
    }
  }
  return null;
};

/** 같은 문제면 그 SRP 상황, 아니면 null */
export const matchPrecomputedSpot = (config: PrecomputedConfig, rangeText: readonly [string, string] | string[]): SrpSpot | null => {
  if (config.rakePercent !== 0 || config.rakeCap !== 0 || config.donkOption) return null;
  if (config.oopTurnDonk.trim() !== "" || config.oopRiverDonk.trim() !== "") return null;
  if (config.addedLines !== "" || config.removedLines !== "") return null;
  if (config.addAllInThreshold !== 150 || config.forceAllInThreshold !== 20 || config.mergingThreshold !== 10) return null;
  if (!BET_FIELDS.every((field) => sameSizes(config[field], betDefault(field)))) return null;
  return sameSpot(config, rangeText);
};

/*
 * 같은 자리·같은 플랍이지만 설정 일부(벳 크기·레이크·올인 기준·동크·편집 줄)가 다를 때 그 상황 (2026-11-30)
 * — 숫자는 다를 수 있다는 안내와 함께 플랍 조회를 권한다. 정확히 같으면 matchPrecomputedSpot이 먼저다.
 */
export const matchNearPrecomputedSpot = (config: PrecomputedConfig, rangeText: readonly [string, string] | string[]): SrpSpot | null =>
  matchPrecomputedSpot(config, rangeText) ? null : sameSpot(config, rangeText);

/*
 * 교육 예제와 같은 문제면 그 예제 (2026-12-24) — 예제 결과는 «결과 바로 보기»로 기다림 없이 볼 수 있는데
 * 녹화에서 같은 판을 직접 계산하다 중간에 멈추는 사람이 많았다. 조건 = PresetsPage load()가 넣는 값 그대로 + 올인 기준 기본값.
 */
let presetRanges: Map<string, [string, string]> | null = null;
export const matchPreset = (config: PrecomputedConfig, rangeText: readonly [string, string] | string[]): Preset | null => {
  if (config.board.length !== 3 || !rangeText[0] || !rangeText[1]) return null;
  if (config.rakePercent !== 0 || config.rakeCap !== 0 || config.donkOption) return null;
  if (config.addedLines !== "" || config.removedLines !== "") return null;
  if (config.addAllInThreshold !== 150 || config.forceAllInThreshold !== 20 || config.mergingThreshold !== 10) return null;
  if (!presetRanges) {
    presetRanges = new Map();
    const manager = RangeManager.new();
    const norm = (text: string) => (manager.from_string(text) ? null : manager.to_string());
    for (const preset of PRESETS) {
      const oop = norm(preset.oopRange);
      const ip = norm(preset.ipRange);
      if (oop !== null && ip !== null) presetRanges.set(preset.id, [oop, ip]);
    }
    manager.free?.();
  }
  const compact = (value: string) => value.split(",").map((v) => v.trim()).filter(Boolean).join(",");
  const boardKey = (cards: readonly (number | null)[]) => [...cards].sort((a, b) => Number(a) - Number(b)).join(",");
  const board = boardKey(config.board);
  return PRESETS.find((preset) => {
    const ranges = presetRanges!.get(preset.id);
    return !!ranges && ranges[0] === rangeText[0] && ranges[1] === rangeText[1] &&
      config.startingPot === preset.startingPot && config.effectiveStack === preset.effectiveStack &&
      boardKey(preset.board.split(" ").map(parseCardString)) === board &&
      BET_FIELDS.every((field) => compact(config[field]) ===
        compact(field.endsWith("Raise") ? preset.raise : field.includes("Flop") ? preset.betFlop : preset.betTurnRiver));
  }) ?? null;
};

export const precomputedStudySearch = (spot: SrpSpot, board: readonly number[]) =>
  buildFlopStudyLink({ spot: spot.id, flop: board.slice(0, 3) });

/*
 * 이용 기록용 — 레인지 글자가 «자리로 채우기»(spot:<상황>.oop|ip) 또는 교육 예제(preset:<id>.oop|ip)의 레인지와
 * RangeManager 정규화 글자까지 같으면 그 이름, 아니면 null. 처음 부를 때 한 번만 정규화해 둔다.
 */
let knownNames: Map<string, string> | null = null;
export const knownRangeName = (rangeText: string): string | null => {
  if (!rangeText) return null;
  if (!knownNames) {
    knownNames = new Map();
    const manager = RangeManager.new();
    const add = (name: string, text: string) => {
      if (manager.from_string(text)) return;
      const key = manager.to_string();
      if (key && !knownNames!.has(key)) knownNames!.set(key, name.toLowerCase());
    };
    for (const spot of SRP_SPOTS) {
      add(`spot:${spot.id}.oop`, spot.oopRange);
      add(`spot:${spot.id}.ip`, spot.ipRange);
    }
    for (const preset of PRESETS) {
      add(`preset:${preset.id}.oop`, preset.oopRange);
      add(`preset:${preset.id}.ip`, preset.ipRange);
    }
    manager.free?.();
  }
  return knownNames.get(rangeText) ?? null;
};
