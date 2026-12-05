import Dexie, { Table } from "dexie";
import type { CustomTrainerAttempt, CustomTrainerBank } from "./custom-trainer";
import { isCustomTrainerBank, restoreCustomTrainerQuestion } from "./custom-trainer";
import { evaluateTrainerAction } from "./trainer";
import { accountScopedDbName, isLocalDataOpen } from "./db";
import { logMySpotMake } from "./usage-analytics";

export const CUSTOM_TRAINER_BANK_LIMIT = 20;
export const CUSTOM_TRAINER_ATTEMPT_LIMIT = 500;

// Separate database and accessors keep these local snapshots out of preset
// stats, account synchronization, daily questions and leaderboard uploads.
// 계정마다 따로(MB-388 ① · 6차 N3): 저장 목록 DB와 같은 꼬리표를 붙이고 같은 관문을 지난다.
class CustomTrainerDB extends Dexie {
  public customTrainerBanks!: Table<CustomTrainerBank, string>;
  public customTrainerAttempts!: Table<CustomTrainerAttempt, number>;

  constructor() {
    super(accountScopedDbName("GTOZeroCustomTrainerDB"));
    this.version(1).stores({
      customTrainerBanks: "id, createdAt",
      customTrainerAttempts: "++id, presetId, timestamp, category, &clientId",
    });
  }
}

const db = new CustomTrainerDB();
const snapshot = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const requireOpen = async () => {
  if (!(await isLocalDataOpen())) throw new Error("LOCAL_DATA_LOCKED");
};

export async function listCustomTrainerBanks() {
  if (!(await isLocalDataOpen())) return [];
  return (await db.customTrainerBanks.orderBy("createdAt").reverse().toArray())
    .filter(isCustomTrainerBank);
}

export async function saveCustomTrainerBank(bank: CustomTrainerBank) {
  await requireOpen();
  const saved = snapshot(bank);
  if (!isCustomTrainerBank(saved)) {
    throw new Error("CUSTOM_TRAINER_INVALID_BANK");
  }
  let replaced = false;
  await db.transaction("rw", db.customTrainerBanks, db.customTrainerAttempts, async () => {
    replaced = (await db.customTrainerBanks.get(saved.id)) !== undefined;
    // A recalculation may change EV despite identical tree/lock identity.
    // Remove older answers with the overwritten snapshot, keeping review honest.
    await db.customTrainerAttempts.where("presetId").equals(saved.id).delete();
    await db.customTrainerBanks.put(saved);
    const excess = await db.customTrainerBanks.orderBy("createdAt").reverse()
      .offset(CUSTOM_TRAINER_BANK_LIMIT).primaryKeys();
    if (excess.length) {
      await db.customTrainerBanks.bulkDelete(excess);
      await db.customTrainerAttempts.where("presetId").anyOf(excess).delete();
    }
  });
  logMySpotMake({
    source: saved.origin?.study ? "study" : saved.origin?.kind === "review" ? "review" : "result",
    id: saved.id,
    board: saved.board,
    pot: saved.startingPot,
    stack: saved.effectiveStack,
    unitScale: saved.unitScale,
    locks: saved.lockCount,
    nodes: saved.nodes.length,
    targetPct: saved.targetExploitabilityPct,
    achievedPct: saved.achievedExploitabilityPct,
    street: saved.origin?.street,
    replaced,
  });
}

export async function deleteCustomTrainerBank(bankId: string) {
  await requireOpen();
  await db.transaction("rw", db.customTrainerBanks, db.customTrainerAttempts, async () => {
    await db.customTrainerAttempts.where("presetId").equals(bankId).delete();
    await db.customTrainerBanks.delete(bankId);
  });
}

export async function getCustomTrainerAttempts(bankId?: string) {
  if (!(await isLocalDataOpen())) return [];
  const attempts = bankId
    ? await db.customTrainerAttempts.where("presetId").equals(bankId).toArray()
    : await db.customTrainerAttempts.toArray();
  return attempts.filter(validAttempt)
    .sort((a, b) => b.timestamp - a.timestamp || (b.id ?? 0) - (a.id ?? 0));
}

function validAttempt(attempt: CustomTrainerAttempt): boolean {
  return attempt?.category === "custom" && typeof attempt.presetId === "string" &&
    /^custom:[a-f0-9]{12}$/.test(attempt.presetId) &&
    typeof attempt.questionId === "string" && attempt.questionId.startsWith(`${attempt.presetId}:`) &&
    typeof attempt.clientId === "string" && !!attempt.clientId &&
    Number.isFinite(attempt.timestamp) && Number.isFinite(attempt.bankCreatedAt) &&
    Number.isInteger(attempt.handPair) && Number.isInteger(attempt.selectedAction) &&
    attempt.selectedAction >= 0 && Number.isInteger(attempt.bestAction) && attempt.bestAction >= 0 &&
    Number.isFinite(attempt.evLossBb) && attempt.evLossBb >= 0;
}

export async function addCustomTrainerAttempt(attempt: CustomTrainerAttempt) {
  await requireOpen();
  const saved = snapshot(attempt);
  if (!validAttempt(saved)) {
    throw new Error("CUSTOM_TRAINER_INVALID_ATTEMPT");
  }
  return db.transaction("rw", db.customTrainerBanks, db.customTrainerAttempts, async () => {
    const bank = await db.customTrainerBanks.get(saved.presetId);
    if (!bank || bank.createdAt !== saved.bankCreatedAt) {
      throw new Error("CUSTOM_TRAINER_SNAPSHOT_REPLACED");
    }
    const question = restoreCustomTrainerQuestion(bank, saved);
    if (!question || saved.selectedAction >= question.node.selectedSpot.actions.length) {
      throw new Error("CUSTOM_TRAINER_INVALID_ATTEMPT");
    }
    const evaluation = evaluateTrainerAction(question, saved.selectedAction);
    if (saved.bestAction !== evaluation.bestAction || saved.evLossBb !== evaluation.evLossBb) {
      throw new Error("CUSTOM_TRAINER_INVALID_ATTEMPT");
    }
    const id = await db.customTrainerAttempts.add(saved);
    const attempts = await db.customTrainerAttempts.where("presetId").equals(saved.presetId).toArray();
    const excess = attempts.sort((a, b) =>
      b.timestamp - a.timestamp || (b.id ?? 0) - (a.id ?? 0))
      .slice(CUSTOM_TRAINER_ATTEMPT_LIMIT).map(item => item.id!);
    if (excess.length) await db.customTrainerAttempts.bulkDelete(excess);
    return id;
  });
}
