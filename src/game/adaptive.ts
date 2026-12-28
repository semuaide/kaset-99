export type GameMode = "shift1999" | "kasetRusak" | "latihan";

export interface AdaptiveProfile {
  level: number; // 1..10
  shiftsPlayed: number;
  shiftsWon: number;
  streakWins: number;
  streakLosses: number;
  avgReactionMs: number;
  falseAlarmsTotal: number;
  avgEndBattery: number;
  perfectBlocksTotal: number;
  luresLandedTotal: number;
  lastDirection: "up" | "down" | "hold";
  lastReason: string;
}

export interface RunTelemetry {
  mode: GameMode;
  won: boolean;
  survivedHours: number; // 0..6
  endBattery: number; // 0..100
  reactionSamplesMs: number[];
  falseAlarms: number;
  perfectBlocks: number;
  luresLanded: number;
}

export interface AdaptiveParams {
  level: number;
  label: string;
  moveIntervalSec: number; // base seconds between entity steps
  doorPatienceSec: number; // how long entity waits at unlocked door before breach
  glitchChance: number; // camera interference probability
  flankChance: number; // probability of smart flanking / lane switch
  batteryDrainMult: number;
  startBattery: number;
  pingClarity: number; // 1 = subtle, 2 = clear amber ping, 3 = full radar assist
  observerActive: boolean;
  lureCooldownSec: number;
}

const STORAGE_KEY = "kaset99-adaptive-v1";

export function defaultProfile(): AdaptiveProfile {
  return {
    level: 3,
    shiftsPlayed: 0,
    shiftsWon: 0,
    streakWins: 0,
    streakLosses: 0,
    avgReactionMs: 3200,
    falseAlarmsTotal: 0,
    avgEndBattery: 32,
    perfectBlocksTotal: 0,
    luresLandedTotal: 0,
    lastDirection: "hold",
    lastReason: "Pola awal shift 1999",
  };
}

export function loadProfile(): AdaptiveProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultProfile();
    const parsed = JSON.parse(raw) as Partial<AdaptiveProfile>;
    const base = defaultProfile();
    const level =
      typeof parsed.level === "number" && Number.isFinite(parsed.level)
        ? Math.max(1, Math.min(10, Math.round(parsed.level)))
        : base.level;
    return {
      ...base,
      ...parsed,
      level,
    };
  } catch {
    return defaultProfile();
  }
}

export function saveProfile(p: AdaptiveProfile) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

export function levelLabel(level: number): string {
  if (level <= 2) return "Pola Tenang";
  if (level <= 4) return "Pola Stabil";
  if (level <= 6) return "Pola Mengintai";
  if (level <= 8) return "Pola Terlatih";
  return "Pola Kaset 99";
}

export function computeParams(level: number, mode: GameMode): AdaptiveParams {
  const lv = Math.max(1, Math.min(10, Math.round(level)));
  const eff =
    mode === "kasetRusak"
      ? Math.min(10, lv + 2)
      : mode === "latihan"
      ? Math.max(1, lv - 2)
      : lv;

  // Smooth curve from Lv1 (welcoming) to Lv10 (intense pro horror)
  const t = (eff - 1) / 9; // 0..1
  const moveIntervalSec = +(9.2 - t * 4.8).toFixed(2); // 9.2s -> 4.4s
  const doorPatienceSec = +(6.8 - t * 3.1).toFixed(2); // 6.8s -> 3.7s
  const glitchChance = +(0.08 + t * 0.38 + (mode === "kasetRusak" ? 0.14 : 0)).toFixed(2);
  const flankChance = +(0.12 + t * 0.52).toFixed(2);
  const batteryDrainMult =
    mode === "latihan"
      ? 0.58
      : +(0.82 + t * 0.36 + (mode === "kasetRusak" ? 0.08 : 0)).toFixed(2);
  const startBattery =
    mode === "latihan" ? 100 : lv <= 2 ? 100 : lv >= 8 ? 94 : 100;
  const pingClarity = mode === "latihan" ? 3 : lv <= 3 ? 2 : 1;
  const observerActive = mode === "kasetRusak" || eff >= 5;
  const lureCooldownSec = +(6.5 + t * 3.5).toFixed(1);

  return {
    level: lv,
    label: levelLabel(lv),
    moveIntervalSec,
    doorPatienceSec,
    glitchChance,
    flankChance,
    batteryDrainMult,
    startBattery,
    pingClarity,
    observerActive,
    lureCooldownSec,
  };
}

export function evaluateMidShift(
  currentLevel: number,
  mode: GameMode,
  cleanHours: number,
  recentMistakes: number,
  batteryPct: number
): { nextLevel: number; delta: -1 | 0 | 1; message: string } {
  if (mode === "latihan") {
    return { nextLevel: currentLevel, delta: 0, message: "" };
  }
  if (cleanHours >= 2 && recentMistakes === 0 && batteryPct >= 46 && currentLevel < 10) {
    const nextLevel = currentLevel + 1;
    return {
      nextLevel,
      delta: 1,
      message: `▲ Pola Entitas Naik · Lv.${nextLevel} — Entitas membaca ritme kunci pintumu.`,
    };
  }
  if (recentMistakes >= 3 && currentLevel > 1) {
    const nextLevel = currentLevel - 1;
    return {
      nextLevel,
      delta: -1,
      message: `▼ Ritme Disesuaikan · Lv.${nextLevel} — Ping kamera diperjelas & cadangan daya aktif.`,
    };
  }
  return { nextLevel: currentLevel, delta: 0, message: "" };
}

export function recordShiftResult(
  profile: AdaptiveProfile,
  run: RunTelemetry
): { profile: AdaptiveProfile; delta: -1 | 0 | 1; summary: string } {
  const avgRunReact =
    run.reactionSamplesMs.length > 0
      ? Math.round(
          run.reactionSamplesMs.reduce((a, b) => a + b, 0) / run.reactionSamplesMs.length
        )
      : profile.avgReactionMs;

  const blendedReact = Math.round(profile.avgReactionMs * 0.6 + avgRunReact * 0.4);
  const blendedBat = Math.round(profile.avgEndBattery * 0.6 + run.endBattery * 0.4);

  let nextLevel = profile.level;
  let delta: -1 | 0 | 1 = 0;
  let reason = "Pola bertahan stabil.";

  if (run.mode !== "latihan") {
    if (run.won) {
      const fastReact = avgRunReact <= 2800;
      const efficient = run.endBattery >= 24 && run.falseAlarms <= 3;
      if ((fastReact || efficient || profile.streakWins + 1 >= 2) && profile.level < 10) {
        nextLevel = profile.level + 1;
        delta = 1;
        reason = `Shift tuntas dengan sisa daya ${Math.round(run.endBattery)}% — Pola Entitas Naik ke Lv.${nextLevel}.`;
      } else {
        reason = `Shift tuntas — pola entitas tetap di Lv.${nextLevel}.`;
      }
    } else {
      const earlyLoss = run.survivedHours < 3;
      const panicLoss = run.falseAlarms >= 4 || profile.streakLosses + 1 >= 2;
      if ((earlyLoss || panicLoss) && profile.level > 1) {
        nextLevel = profile.level - 1;
        delta = -1;
        reason = `Ritme diturunkan ke Lv.${nextLevel} — ping kamera lebih jelas & entitas sedikit melambat.`;
      } else {
        reason = `Hampir mencapai 06:00 — pola entitas dipertahankan di Lv.${nextLevel}.`;
      }
    }
  } else {
    reason = "Mode Arsip Latihan tidak mengubah level adaptif.";
  }

  const next: AdaptiveProfile = {
    level: nextLevel,
    shiftsPlayed: profile.shiftsPlayed + 1,
    shiftsWon: profile.shiftsWon + (run.won ? 1 : 0),
    streakWins: run.won ? profile.streakWins + 1 : 0,
    streakLosses: run.won ? 0 : profile.streakLosses + 1,
    avgReactionMs: blendedReact,
    falseAlarmsTotal: profile.falseAlarmsTotal + run.falseAlarms,
    avgEndBattery: blendedBat,
    perfectBlocksTotal: profile.perfectBlocksTotal + run.perfectBlocks,
    luresLandedTotal: profile.luresLandedTotal + run.luresLanded,
    lastDirection: delta > 0 ? "up" : delta < 0 ? "down" : "hold",
    lastReason: reason,
  };

  saveProfile(next);
  return { profile: next, delta, summary: reason };
}
