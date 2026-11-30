import type { ManiaNote } from "../../types";
import type { HitResult, ManiaJudgement } from "../playtestJudgements";

/**
 * osu!mania's health, computed from a playtest's judgements.
 *
 * Cascade's playtest has no failing, but osu!'s HP bar and the ranking
 * screen's graph both show health, so it is worked out here with osu!'s own
 * rules as osu!lazer carries them over from stable (ManiaHealthProcessor on
 * LegacyDrainingHealthProcessor): mania does not drain over time, every
 * judgement moves health by a fixed amount for the map's HP, and the gains
 * are scaled by a multiplier stable tunes per map by simulating a perfect
 * play. Breaks are not modelled (Cascade does not store them), which only
 * matters to that tuning on maps with very long gaps.
 */

type Part = HitResult["part"];

/** IBeatmapDifficultyInfo.DifficultyRange: linear from 0 to 5 and 5 to 10. */
function difficultyRange(difficulty: number, min: number, mid: number, max: number): number {
  if (difficulty > 5) return mid + ((max - mid) * (difficulty - 5)) / 5;
  if (difficulty < 5) return mid + ((mid - min) * (difficulty - 5)) / 5;
  return mid;
}

/** Health change for a judgement, before the multiplier on gains. */
function baseIncrease(judgement: ManiaJudgement, part: Part, drainRate: number): { amount: number; scaled: boolean } {
  switch (judgement) {
    case "miss":
      return {
        amount: -(drainRate + 1) * (part === "rice" ? 0.0075 : 0.00375),
        scaled: false,
      };
    case "50":
      return { amount: -(drainRate + 1) * 0.0016, scaled: false };
    case "100":
      return { amount: 0, scaled: false };
    case "200":
      return { amount: 0.004 - drainRate * 0.0004, scaled: true };
    case "300":
      return { amount: 0.005 - drainRate * 0.0005, scaled: true };
    case "max":
      return { amount: 0.0055 - drainRate * 0.0005, scaled: true };
  }
}

/**
 * HpMultiplierNormal: LegacyDrainingHealthProcessor.ComputeDrainRate run over
 * the notes with every judgement perfect, raising the multiplier until a
 * perfect play recovers enough health.
 */
export function legacyHpMultiplier(notes: readonly ManiaNote[], drainRate: number): number {
  const sorted = [...notes].sort((a, b) => a.startTime - b.startTime);
  if (!sorted.length) return 1;
  const lowestHpEver = difficultyRange(drainRate, 0.975, 0.8, 0.3);
  const lowestHpEnd = difficultyRange(drainRate, 0.99, 0.9, 0.4);
  const recoveryAvailable = difficultyRange(drainRate, 0.04, 0.02, 0);
  const perfect = 0.0055 - drainRate * 0.0005;

  let multiplier = 1;
  let testDrop = 0.00025;
  for (let iteration = 0; iteration < 10_000; iteration++) {
    let hp = 1;
    let hpUncapped = 1;
    let lastTime = sorted[0].startTime;
    let fail = false;
    const increase = (amount: number) => {
      hpUncapped += amount;
      hp = Math.max(0, Math.min(1, hp + amount));
    };
    const reduce = (amount: number) => {
      hpUncapped = Math.max(0, hpUncapped - amount);
      hp = Math.max(0, hp - amount);
    };
    for (const note of sorted) {
      const end = note.endTime ?? note.startTime;
      reduce(testDrop * (note.startTime - lastTime));
      lastTime = end;
      if (hp <= lowestHpEver) {
        fail = true;
        testDrop *= 0.96;
        break;
      }
      const reduction = testDrop * (end - note.startTime);
      const overkill = Math.max(0, reduction - hp);
      reduce(reduction);
      // Nested objects: a hold's head and tail each score a perfect.
      if (note.endTime !== undefined && note.endTime > note.startTime) {
        increase(multiplier * perfect);
        increase(multiplier * perfect);
      }
      if (overkill > 0 && hp - overkill <= lowestHpEver) {
        fail = true;
        testDrop *= 0.96;
        break;
      }
      // A plain note's own perfect; a hold itself scores nothing.
      if (!(note.endTime !== undefined && note.endTime > note.startTime)) increase(multiplier * perfect);
    }
    if (!fail && hp < lowestHpEnd) {
      fail = true;
      testDrop *= 0.94;
      multiplier *= 1.01;
    }
    const recovery = (hpUncapped - 1) / Math.max(1, sorted.length);
    if (!fail && recovery < recoveryAvailable) {
      fail = true;
      testDrop *= 0.96;
      multiplier *= 1.01;
    }
    if (!fail) return Number.isFinite(multiplier) ? multiplier : 1;
  }
  return Number.isFinite(multiplier) ? multiplier : 1;
}

export type HealthRules = { drainRate: number; multiplier: number };

export function healthRules(notes: readonly ManiaNote[], drainRate: number): HealthRules {
  const dr = Number.isFinite(drainRate) ? Math.max(0, Math.min(10, drainRate)) : 5;
  return { drainRate: dr, multiplier: legacyHpMultiplier(notes, dr) };
}

/** Health after a judgement, kept between 0 and 1. */
export function applyJudgementToHealth(
  health: number,
  judgement: ManiaJudgement,
  part: Part,
  rules: HealthRules,
): number {
  const { amount, scaled } = baseIncrease(judgement, part, rules.drainRate);
  return Math.max(0, Math.min(1, health + (scaled ? amount * rules.multiplier : amount)));
}

export type HealthPoint = { time: number; health: number };
