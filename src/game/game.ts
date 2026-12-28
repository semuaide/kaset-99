import {
  computeParams,
  evaluateMidShift,
  loadProfile,
  recordShiftResult,
  type AdaptiveParams,
  type AdaptiveProfile,
  type GameMode,
} from "./adaptive";
import { VhsAudio } from "./audio";
import { KasetScene, ROOMS, type SceneSnapshot, type ViewId } from "./scene";

export type GameState = "title" | "play" | "ended";

export interface HudSnapshot {
  state: GameState;
  mode: GameMode;
  view: ViewId;
  zoom: boolean;
  clockText: string;
  hourIndex: number; // 0..6
  battery: number;
  usageBars: number; // 1..4
  leftLocked: boolean;
  rightLocked: boolean;
  doorCheck: boolean;
  blackout: boolean;
  lureCooldown: number;
  lureRoom: Exclude<ViewId, "pos"> | null;
  glitchIntensity: number; // 0..1
  pingRooms: Exclude<ViewId, "pos">[];
  dangerLeft: boolean;
  dangerRight: boolean;
  adaptiveLevel: number;
  adaptiveLabel: string;
  observerWarning: boolean;
  perkToast: string;
  adaptiveToast: string;
  statusHint: string;
}

export interface EndSummary {
  won: boolean;
  mode: GameMode;
  survivedText: string;
  survivedHours: number;
  endBattery: number;
  perfectBlocks: number;
  luresLanded: number;
  falseAlarms: number;
  adaptiveDelta: -1 | 0 | 1;
  adaptiveSummary: string;
  newLevel: number;
  newLabel: string;
  cause: string;
}

const WEST_PATH: ("c1" | "c2" | "c3" | "doorLeft")[] = ["c1", "c2", "c3", "doorLeft"];
const EAST_PATH: ("c6" | "c4" | "c5" | "doorRight")[] = ["c6", "c4", "c5", "doorRight"];

// 22s per in-game hour -> 132s full 00:00-06:00 shift (tight, replayable, addictive)
const SEC_PER_HOUR = 22;

export class KasetGame {
  public audio = new VhsAudio();
  public scene: KasetScene;
  public profile: AdaptiveProfile = loadProfile();
  public params: AdaptiveParams = computeParams(this.profile.level, "shift1999");

  public state: GameState = "title";
  public mode: GameMode = "shift1999";

  private view: ViewId = "pos";
  private zoom = false;
  private panOffset = 0;
  private leftLocked = false;
  private rightLocked = false;
  private doorCheckTimer = 0;
  private blackout = false;
  private blackoutSurviveTimer = 0;

  private elapsedSec = 0;
  private lastHourMark = 0;
  private cleanHours = 0;
  private recentMistakes = 0;
  private battery = 100;

  private westIdx = 0;
  private eastIdx = 0;
  private westTimer = 5.5;
  private eastTimer = 7.2;
  private westDoorTimer = 0;
  private eastDoorTimer = 0;
  private westAlertAt = 0;
  private eastAlertAt = 0;

  private observerCam: Exclude<ViewId, "pos"> | null = null;
  private observerTimer = 11;
  private observerStareSec = 0;

  private lureCooldown = 0;
  private lureRoom: Exclude<ViewId, "pos"> | null = null;
  private lureVisualTimer = 0;

  private glitchIntensity = 0;
  private heartbeatTimer = 0;
  private breachSide: "left" | "right" | null = null;
  private breachTimer = 0;

  // Automatic perks (no modal popups!)
  private perkGlitchMult = 1;
  private perkPingBonus = 0;
  private perkToast = "";
  private perkToastTimer = 0;
  private adaptiveToast = "";
  private adaptiveToastTimer = 0;

  // Telemetry for adaptive engine
  private reactionSamplesMs: number[] = [];
  private falseAlarms = 0;
  private perfectBlocks = 0;
  private luresLanded = 0;

  private rafId = 0;
  private lastTs = 0;
  private onHud: (hud: HudSnapshot) => void;
  private onEnd: (end: EndSummary) => void;

  constructor(
    canvas: HTMLCanvasElement,
    onHud: (hud: HudSnapshot) => void,
    onEnd: (end: EndSummary) => void
  ) {
    this.scene = new KasetScene(canvas);
    this.onHud = onHud;
    this.onEnd = onEnd;
    this.lastTs = performance.now();
    this.loop(this.lastTs);
  }

  public start(mode: GameMode) {
    this.audio.unlock();
    this.profile = loadProfile();
    this.mode = mode;
    this.params = computeParams(this.profile.level, mode);

    this.state = "play";
    this.view = "pos";
    this.zoom = false;
    this.panOffset = 0;
    this.leftLocked = false;
    this.rightLocked = false;
    this.doorCheckTimer = 0;
    this.blackout = false;
    this.blackoutSurviveTimer = 0;

    this.elapsedSec = 0;
    this.lastHourMark = 0;
    this.cleanHours = 0;
    this.recentMistakes = 0;
    this.battery = this.params.startBattery;

    this.westIdx = 0;
    this.eastIdx = 0;
    this.westTimer = this.params.moveIntervalSec * 0.75;
    this.eastTimer = this.params.moveIntervalSec * 1.1;
    this.westDoorTimer = 0;
    this.eastDoorTimer = 0;
    this.westAlertAt = 0;
    this.eastAlertAt = 0;

    this.observerCam = null;
    this.observerTimer = 10;
    this.observerStareSec = 0;

    this.lureCooldown = 0;
    this.lureRoom = null;
    this.lureVisualTimer = 0;
    this.glitchIntensity = 0.25;
    this.breachSide = null;
    this.breachTimer = 0;

    this.perkGlitchMult = 1;
    this.perkPingBonus = 0;
    this.perkToast = "";
    this.perkToastTimer = 0;
    this.adaptiveToast = "";
    this.adaptiveToastTimer = 0;

    this.reactionSamplesMs = [];
    this.falseAlarms = 0;
    this.perfectBlocks = 0;
    this.luresLanded = 0;

    this.audio.setCamMode(false);
    this.audio.playCamClick();
    this.emitHud();
  }

  public exitToTitle() {
    this.state = "title";
    this.view = "pos";
    this.leftLocked = false;
    this.rightLocked = false;
    this.blackout = false;
    this.breachSide = null;
    this.audio.setCamMode(false);
    this.emitHud();
  }

  public setView(v: ViewId) {
    if (this.state !== "play" || this.breachSide) return;
    if (this.blackout && v !== "pos") return;
    if (this.view === v) return;
    this.audio.unlock();
    this.view = v;
    this.zoom = false;
    this.panOffset = 0;
    this.glitchIntensity = Math.min(1, 0.42 * this.perkGlitchMult);
    this.audio.playCamClick();
    this.audio.setCamMode(v !== "pos");
    this.emitHud();
  }

  public toggleZoom() {
    if (this.state !== "play" || this.view === "pos" || this.blackout) return;
    this.zoom = !this.zoom;
    this.audio.playCamClick();
    this.emitHud();
  }

  public nudgePan(delta: number) {
    if (this.state !== "play") return;
    this.panOffset = Math.max(-1, Math.min(1, this.panOffset + delta));
  }

  public toggleDoor(side: "left" | "right") {
    if (this.state !== "play" || this.blackout || this.breachSide) return;
    this.audio.unlock();

    if (side === "left") {
      this.leftLocked = !this.leftLocked;
      this.audio.playDoor(this.leftLocked);
      if (this.leftLocked) {
        if (this.westIdx >= 2) {
          if (this.westAlertAt > 0) {
            this.reactionSamplesMs.push(performance.now() - this.westAlertAt);
            this.westAlertAt = 0;
          }
        } else {
          this.falseAlarms++;
          this.recentMistakes++;
        }
      }
    } else {
      this.rightLocked = !this.rightLocked;
      this.audio.playDoor(this.rightLocked);
      if (this.rightLocked) {
        if (this.eastIdx >= 2) {
          if (this.eastAlertAt > 0) {
            this.reactionSamplesMs.push(performance.now() - this.eastAlertAt);
            this.eastAlertAt = 0;
          }
        } else {
          this.falseAlarms++;
          this.recentMistakes++;
        }
      }
    }
    this.emitHud();
  }

  public triggerDoorCheck() {
    if (this.state !== "play" || this.blackout || this.breachSide) return;
    this.audio.unlock();
    this.view = "pos";
    this.audio.setCamMode(false);
    this.doorCheckTimer = 2.6;
    this.battery = Math.max(0, this.battery - 0.6);
    this.audio.playCamClick();
    this.emitHud();
  }

  public triggerLure() {
    if (
      this.state !== "play" ||
      this.view === "pos" ||
      this.blackout ||
      this.breachSide ||
      this.lureCooldown > 0
    ) {
      return;
    }
    this.audio.unlock();
    const targetRoom = this.view;
    this.lureRoom = targetRoom;
    this.lureVisualTimer = 2.4;
    this.lureCooldown = this.params.lureCooldownSec;
    this.battery = Math.max(0, this.battery - 1.4);
    this.audio.playLure();

    // Check if lure pulls West or East entity back!
    const westCur = WEST_PATH[this.westIdx];
    const eastCur = EAST_PATH[this.eastIdx];
    let pulled = false;

    if (
      (targetRoom === "c1" && (westCur === "c2" || westCur === "c3")) ||
      (targetRoom === "c2" && (westCur === "c3" || westCur === "doorLeft"))
    ) {
      this.westIdx = targetRoom === "c1" ? 0 : 1;
      this.westDoorTimer = 0;
      this.westTimer = this.params.moveIntervalSec * 1.05;
      pulled = true;
    }
    if (
      (targetRoom === "c6" && (eastCur === "c4" || eastCur === "c5")) ||
      (targetRoom === "c4" && (eastCur === "c5" || eastCur === "doorRight"))
    ) {
      this.eastIdx = targetRoom === "c6" ? 0 : 1;
      this.eastDoorTimer = 0;
      this.eastTimer = this.params.moveIntervalSec * 1.05;
      pulled = true;
    }

    if (pulled) {
      this.luresLanded++;
      this.grantPerk("🔊 Pancingan Jitu! Entitas tertarik mundur (+4% Daya)", 4);
    } else {
      this.grantPerk("🔊 Sinyal interkom diputar di " + ROOMS.find((r) => r.id === targetRoom)!.code, 0);
    }

    this.emitHud();
  }

  private grantPerk(toast: string, batteryBonus = 0) {
    if (batteryBonus > 0) {
      this.battery = Math.min(100, this.battery + batteryBonus);
    }
    this.perkToast = toast;
    this.perkToastTimer = 3.6;
  }

  private triggerBreach(side: "left" | "right", cause: string) {
    if (this.breachSide) return;
    this.view = "pos";
    this.audio.setCamMode(false);
    this.breachSide = side;
    this.breachTimer = 0.85;
    this.glitchIntensity = 1;
    this.audio.playBreachSting();

    window.setTimeout(() => {
      if (this.state === "play") {
        this.finishRun(false, cause);
      }
    }, 820);
  }

  private finishRun(won: boolean, cause: string) {
    if (this.state !== "play") return;
    this.state = "ended";
    this.audio.setCamMode(false);
    if (won) this.audio.playShiftWin();

    const survivedHours = won ? 6 : Math.min(5.9, +(this.elapsedSec / SEC_PER_HOUR).toFixed(1));
    const { profile, delta, summary } = recordShiftResult(this.profile, {
      mode: this.mode,
      won,
      survivedHours,
      endBattery: this.battery,
      reactionSamplesMs: this.reactionSamplesMs,
      falseAlarms: this.falseAlarms,
      perfectBlocks: this.perfectBlocks,
      luresLanded: this.luresLanded,
    });
    this.profile = profile;
    this.params = computeParams(profile.level, this.mode);

    this.onEnd({
      won,
      mode: this.mode,
      survivedText: won ? "06:00" : this.formatClock(),
      survivedHours,
      endBattery: Math.round(this.battery),
      perfectBlocks: this.perfectBlocks,
      luresLanded: this.luresLanded,
      falseAlarms: this.falseAlarms,
      adaptiveDelta: delta,
      adaptiveSummary: summary,
      newLevel: profile.level,
      newLabel: this.params.label,
      cause,
    });
    this.emitHud();
  }

  private formatClock(): string {
    const totalMins = Math.min(360, Math.floor((this.elapsedSec / SEC_PER_HOUR) * 60));
    const hh = Math.floor(totalMins / 60);
    const mm = totalMins % 60;
    return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  }

  private getUsageBars(): number {
    if (this.blackout) return 0;
    let bars = 1;
    if (this.view !== "pos") bars += 1;
    if (this.leftLocked) bars += 1;
    if (this.rightLocked) bars += 1;
    return Math.min(4, bars);
  }

  private stepPlay(dt: number) {
    if (this.breachSide) {
      this.breachTimer = Math.max(0, this.breachTimer - dt);
      return;
    }

    // Shift timer
    this.elapsedSec += dt;
    const curHour = Math.floor(this.elapsedSec / SEC_PER_HOUR);
    if (curHour >= 6) {
      this.finishRun(true, "Shift 06:00 tuntas! Semua kaset arsip aman.");
      return;
    }

    // Hourly progression + automatic perk & mid-shift adaptive check
    if (curHour > this.lastHourMark) {
      this.lastHourMark = curHour;
      this.cleanHours++;
      if (curHour === 2) {
        this.perkGlitchMult = 0.72;
        this.grantPerk("📡 Filter Sinyal Aktif — Gangguan VHS -28%", 5);
      } else if (curHour === 4) {
        this.perkPingBonus = 1;
        this.grantPerk("⚡ Kapasitor Cadangan (+8% Daya) & Sensor Koridor", 8);
      }
      const mid = evaluateMidShift(
        this.params.level,
        this.mode,
        this.cleanHours,
        this.recentMistakes,
        this.battery
      );
      if (mid.delta !== 0) {
        this.params = computeParams(mid.nextLevel, this.mode);
        this.adaptiveToast = mid.message;
        this.adaptiveToastTimer = 4.6;
        if (mid.delta < 0) {
          this.battery = Math.min(100, this.battery + 10);
        }
        this.cleanHours = 0;
        this.recentMistakes = 0;
      }
    }

    // Timers
    if (this.doorCheckTimer > 0) this.doorCheckTimer = Math.max(0, this.doorCheckTimer - dt);
    if (this.lureCooldown > 0) this.lureCooldown = Math.max(0, this.lureCooldown - dt);
    if (this.lureVisualTimer > 0) {
      this.lureVisualTimer = Math.max(0, this.lureVisualTimer - dt);
      if (this.lureVisualTimer === 0) this.lureRoom = null;
    }
    if (this.perkToastTimer > 0) {
      this.perkToastTimer = Math.max(0, this.perkToastTimer - dt);
      if (this.perkToastTimer === 0) this.perkToast = "";
    }
    if (this.adaptiveToastTimer > 0) {
      this.adaptiveToastTimer = Math.max(0, this.adaptiveToastTimer - dt);
      if (this.adaptiveToastTimer === 0) this.adaptiveToast = "";
    }
    this.glitchIntensity = Math.max(0.06, this.glitchIntensity - dt * 1.4);

    // Battery drain
    if (!this.blackout) {
      const bars = this.getUsageBars();
      // Tuned so smart play finishes with ~25-45% battery, careless double-locking drains fast
      const ratePerSec = [0, 0.34, 0.62, 1.38, 2.35][bars] * this.params.batteryDrainMult;
      this.battery = Math.max(0, this.battery - ratePerSec * dt);
      if (this.battery <= 0) {
        this.blackout = true;
        this.leftLocked = false;
        this.rightLocked = false;
        this.view = "pos";
        this.audio.setCamMode(false);
        this.audio.playDoor(false);
        this.blackoutSurviveTimer = 6.5;
      }
    } else {
      this.blackoutSurviveTimer -= dt;
      if (this.blackoutSurviveTimer <= 0) {
        this.triggerBreach("left", "Daya cadangan habis — pintu magnetik terbuka di tengah gelap.");
        return;
      }
    }

    // Entity 1: Penjaga Pita (West Lane)
    if (this.westIdx < 3) {
      this.westTimer -= dt;
      if (this.westTimer <= 0) {
        this.westIdx++;
        this.westTimer = this.params.moveIntervalSec * (0.85 + Math.random() * 0.35);
        this.audio.playFootstep(this.westIdx === 3 ? 0.95 : 0.45);
        if (this.westIdx === 2 || this.westIdx === 3) {
          this.westAlertAt = performance.now();
        }
        if (this.westIdx === 3) {
          this.westDoorTimer = this.params.doorPatienceSec;
          if (Math.random() < this.params.glitchChance) {
            this.glitchIntensity = Math.min(1, 0.72 * this.perkGlitchMult);
          }
        }
      }
    } else {
      // At Left Door!
      this.westDoorTimer -= dt;
      if (this.leftLocked) {
        if (this.westDoorTimer <= this.params.doorPatienceSec * 0.48) {
          // Successfully blocked!
          this.perfectBlocks++;
          this.audio.playBlockSuccess();
          this.westIdx = Math.random() < this.params.flankChance ? 1 : 0;
          this.westDoorTimer = 0;
          this.westTimer = this.params.moveIntervalSec * 1.1;
          this.grantPerk("🛡️ Blokir Tepat di Pintu Kiri! (+3% Daya)", 3);
        }
      } else if (this.westDoorTimer <= 0) {
        this.triggerBreach("left", "Penjaga Pita menerobos Pintu Kiri sebelum sempat dikunci.");
        return;
      }
    }

    // Entity 2: Bayangan Sinyal (East Lane)
    if (this.eastIdx < 3) {
      this.eastTimer -= dt;
      if (this.eastTimer <= 0) {
        this.eastIdx++;
        this.eastTimer = this.params.moveIntervalSec * (0.9 + Math.random() * 0.38);
        this.audio.playFootstep(this.eastIdx === 3 ? 0.95 : 0.42);
        if (this.eastIdx === 2 || this.eastIdx === 3) {
          this.eastAlertAt = performance.now();
        }
        if (this.eastIdx === 3) {
          this.eastDoorTimer = this.params.doorPatienceSec;
          if (Math.random() < this.params.glitchChance) {
            this.glitchIntensity = Math.min(1, 0.78 * this.perkGlitchMult);
          }
        }
      }
    } else {
      // At Right Door!
      this.eastDoorTimer -= dt;
      if (this.rightLocked) {
        if (this.eastDoorTimer <= this.params.doorPatienceSec * 0.48) {
          this.perfectBlocks++;
          this.audio.playBlockSuccess();
          this.eastIdx = Math.random() < this.params.flankChance ? 1 : 0;
          this.eastDoorTimer = 0;
          this.eastTimer = this.params.moveIntervalSec * 1.1;
          this.grantPerk("🛡️ Blokir Tepat di Pintu Kanan! (+3% Daya)", 3);
        }
      } else if (this.eastDoorTimer <= 0) {
        this.triggerBreach("right", "Bayangan Sinyal menyusup lewat Pintu Kanan.");
        return;
      }
    }

    // Entity 3: Pengamat 99 (Camera Observer)
    if (this.params.observerActive) {
      this.observerTimer -= dt;
      if (this.observerTimer <= 0) {
        if (this.observerCam) {
          this.observerCam = null;
          this.observerTimer = 10 + Math.random() * 6;
        } else {
          const cams: Exclude<ViewId, "pos">[] = ["c1", "c2", "c3", "c4", "c5", "c6"];
          this.observerCam = cams[Math.floor(Math.random() * cams.length)];
          this.observerTimer = 7.5;
        }
      }
      if (this.observerCam && this.view === this.observerCam) {
        this.observerStareSec += dt;
        this.glitchIntensity = Math.max(this.glitchIntensity, 0.55 * this.perkGlitchMult);
        if (this.observerStareSec > 1.2) {
          this.battery = Math.max(0, this.battery - 2.2 * dt);
        }
      } else {
        this.observerStareSec = 0;
      }
    }

    // Heartbeat tension when an entity is outside an unlocked door
    const anyDanger = (this.westIdx === 3 && !this.leftLocked) || (this.eastIdx === 3 && !this.rightLocked);
    if (anyDanger) {
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.audio.playHeartbeat(0.75);
        this.heartbeatTimer = 1.15;
      }
    }
  }

  private getPingRooms(): Exclude<ViewId, "pos">[] {
    const out: Exclude<ViewId, "pos">[] = [];
    const clarity = this.params.pingClarity + this.perkPingBonus;
    const westCur = WEST_PATH[this.westIdx];
    const eastCur = EAST_PATH[this.eastIdx];
    if (clarity >= 3) {
      if (westCur !== "doorLeft") out.push(westCur);
      if (eastCur !== "doorRight") out.push(eastCur);
    } else if (clarity >= 2) {
      if (westCur === "c2" || westCur === "c3") out.push(westCur);
      if (eastCur === "c4" || eastCur === "c5") out.push(eastCur);
    } else {
      if (westCur === "c3") out.push("c3");
      if (eastCur === "c5") out.push("c5");
    }
    return out;
  }

  private getStatusHint(): string {
    if (this.blackout) return "DAYA HABIS — Bertahan hingga 06:00...";
    if (this.westIdx === 3 && !this.leftLocked) return "⚠ Sosok di PINTU KIRI — Kunci sekarang!";
    if (this.eastIdx === 3 && !this.rightLocked) return "⚠ Sosok di PINTU KANAN — Kunci sekarang!";
    if (this.observerCam && this.view === this.observerCam) {
      return "⚠ Pengamat Kaset 99 menatap lensa — Pindah kamera!";
    }
    if (this.view === "pos") {
      return "Pantau C1–C6 · Kunci pintu saat entitas mendekat";
    }
    const r = ROOMS.find((x) => x.id === this.view)!;
    return `${r.code} · ${r.name} — Pancing suara untuk tarik entitas mundur`;
  }

  private emitHud() {
    this.onHud({
      state: this.state,
      mode: this.mode,
      view: this.view,
      zoom: this.zoom,
      clockText: this.formatClock(),
      hourIndex: Math.min(6, Math.floor(this.elapsedSec / SEC_PER_HOUR)),
      battery: Math.round(this.battery),
      usageBars: this.getUsageBars(),
      leftLocked: this.leftLocked,
      rightLocked: this.rightLocked,
      doorCheck: this.doorCheckTimer > 0,
      blackout: this.blackout,
      lureCooldown: Math.ceil(this.lureCooldown),
      lureRoom: this.lureRoom,
      glitchIntensity: this.glitchIntensity,
      pingRooms: this.getPingRooms(),
      dangerLeft: this.westIdx === 3 && !this.leftLocked,
      dangerRight: this.eastIdx === 3 && !this.rightLocked,
      adaptiveLevel: this.params.level,
      adaptiveLabel: this.params.label,
      observerWarning: Boolean(this.observerCam && this.view === this.observerCam),
      perkToast: this.perkToast,
      adaptiveToast: this.adaptiveToast,
      statusHint: this.getStatusHint(),
    });
  }

  private hudAccum = 0;

  private loop = (ts: number) => {
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;

    if (this.state === "play") {
      this.stepPlay(dt);
      this.hudAccum += dt;
      if (this.hudAccum >= 0.12) {
        this.hudAccum = 0;
        this.emitHud();
      }
    }

    const snap: SceneSnapshot = {
      view: this.state === "title" ? "pos" : this.view,
      zoom: this.zoom,
      leftLocked: this.state === "title" ? false : this.leftLocked,
      rightLocked: this.state === "title" ? false : this.rightLocked,
      doorCheck: this.state === "title" ? false : this.doorCheckTimer > 0,
      blackout: this.state === "title" ? false : this.blackout,
      westLocation: this.state === "title" ? "c3" : WEST_PATH[this.westIdx],
      eastLocation: this.state === "title" ? "c5" : EAST_PATH[this.eastIdx],
      observerCam: this.state === "title" ? null : this.observerCam,
      lureRoom: this.lureRoom,
      breachSide: this.breachSide,
      panOffset: this.state === "title" ? Math.sin(ts * 0.00045) * 0.42 : this.panOffset,
    };

    this.scene.update(dt, snap);
    this.rafId = requestAnimationFrame(this.loop);
  };

  public dispose() {
    cancelAnimationFrame(this.rafId);
    this.scene.dispose();
  }
}
