import * as Phaser from "phaser";
import { FRAME_HEIGHT, makeAnims, type Direction } from "../config/animations";
import { EMOTE_SHEET_KEY, EMOTE_ANIMS } from "../config/emotes";
import { ChatBubble } from "./ChatBubble";
import type { Pathfinder, PathPoint } from "../utils/Pathfinder";
import { buildSpriteFrames } from "../utils/MapHelpers";
import {
  WANDER_INITIAL_MIN,
  WANDER_INITIAL_MAX,
  EMOTE_Y_OFFSET,
  BUBBLE_Y_OFFSET,
} from "@/lib/constants";
import type { AgentSignalFlag, SeatState } from "@/types/game";
import type { OfficeEvent } from "@/lib/officeEvents";
import type { OfficeEventSceneFxSpec } from "@/lib/officeEventSceneFx";
import {
  getOfficeReactionWaypoint,
  shouldAnimateOfficeEventReaction,
} from "@/lib/officeEventReactions";

// Sub-modules
import type { WorkerCtx, WorkerStatus, QueuedTask, POI } from "./worker/types";
import {
  BODY_WIDTH,
  BODY_HEIGHT,
  BODY_OFFSET_X,
  BODY_OFFSET_Y,
  updateMovement,
  navigateTo as movNavigateTo,
  navigateHome as movNavigateHome,
  isAtHomePose as movIsAtHomePose,
} from "./worker/movement";
import {
  resetWanderClock,
  scheduleWander as idleScheduleWander,
  stopIdleActivity as idleStopIdleActivity,
} from "./worker/idle";
import {
  assignTask as taskAssignTask,
  completeTask as taskCompleteTask,
  failTask as taskFailTask,
  abortTask as taskAbortTask,
  enqueueTask as taskEnqueueTask,
} from "./worker/task";

export { resetWanderClock };
export type { WorkerStatus, POI };

export class Worker implements WorkerCtx {
  sprite: Phaser.Physics.Arcade.Sprite;
  bubble: ChatBubble;
  readonly seatId: string;
  readonly label: string;
  readonly spriteKey: string;
  readonly avatarKey?: string;
  readonly homeX: number;
  readonly homeY: number;
  readonly scene: Phaser.Scene;
  readonly initialFacing: Direction;

  // Movement state (exposed for sub-modules via WorkerCtx)
  facing: Direction;
  moveTarget: { x: number; y: number } | null = null;
  currentPath: PathPoint[] = [];
  pathIndex = 0;
  isReturningHome = false;
  faceTarget: { x: number; y: number } | null = null;
  arrivalFacing: Direction | null = null;
  onArrival: (() => void) | null = null;
  stuckFrames = 0;
  lastX = 0;
  lastY = 0;
  pathfinder: Pathfinder | null = null;

  // Idle / wander state
  canWander = true;
  isWandering = false;
  pois: POI[] = [];
  wanderTimer: Phaser.Time.TimerEvent | null = null;
  activityTimer: Phaser.Time.TimerEvent | null = null;
  interactionLocked = false;

  // Task state
  _status: WorkerStatus = "idle";
  assignedRunId: string | null = null;
  currentTaskMessage: string | null = null;
  taskQueue: QueuedTask[] = [];
  taskVisualTimer: Phaser.Time.TimerEvent | null = null;

  // Internal
  private nameTag: Phaser.GameObjects.Text;
  private taskStatusText: Phaser.GameObjects.Text;
  private statusDot: Phaser.GameObjects.Arc;
  private deskPulse: Phaser.GameObjects.Ellipse;
  private deskPulseTween: Phaser.Tweens.Tween | null = null;
  private sceneBeacon: Phaser.GameObjects.Ellipse;
  private sceneBeaconTween: Phaser.Tweens.Tween | null = null;
  private runtimeTaskSnippet: string | null = null;
  private runtimeSignalFlags: AgentSignalFlag[] = [];
  private rosterKey?: string;
  private emoteSprite: Phaser.GameObjects.Sprite | null = null;
  private avatarPortrait: Phaser.GameObjects.Image | null = null;
  private currentEmoteKey: string | null = null;
  private initTimer: Phaser.Time.TimerEvent | null = null;
  private officeReactionTimer: Phaser.Time.TimerEvent | null = null;
  private paused = false;
  private savedVx = 0;
  private savedVy = 0;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    spriteKey: string,
    seatId: string,
    label: string,
    avatarKey?: string,
    facing: Direction = "up",
  ) {
    this.scene = scene;
    this.seatId = seatId;
    this.label = label;
    this.spriteKey = spriteKey;
    this.avatarKey = avatarKey;
    this.facing = facing;
    this.initialFacing = facing;
    this.homeX = x;
    this.homeY = y;

    this.ensureAnims(scene, spriteKey);

    this.sprite = scene.physics.add.sprite(x, y, spriteKey, 0);
    this.sprite.setDepth(5);
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    body.setSize(BODY_WIDTH, BODY_HEIGHT);
    body.setOffset(BODY_OFFSET_X, BODY_OFFSET_Y);
    body.allowGravity = false;
    body.pushable = false;
    body.mass = 999;

    this.sprite.anims.play(`${spriteKey}:idle-${facing}`);

    this.deskPulse = scene.add.ellipse(x, y + 10, 34, 18, 0x111827, 0.14);
    this.deskPulse.setDepth(3);
    this.deskPulse.setVisible(false);

    this.sceneBeacon = scene.add.ellipse(x, y + 10, 26, 12, 0x38bdf8, 0.2);
    this.sceneBeacon.setDepth(4);
    this.sceneBeacon.setVisible(false);

    const nameY = y + FRAME_HEIGHT / 2 + 2;
    this.nameTag = scene.add
      .text(x, nameY, label, {
        fontFamily: '"Press Start 2P", monospace',
        fontSize: "8px",
        color: "#e0e0e0",
        backgroundColor: "rgba(0,0,0,0.7)",
        padding: { x: 4, y: 2 },
        align: "center",
      })
      .setOrigin(0.5, 0)
      .setDepth(20);

    this.statusDot = scene.add.circle(x - this.nameTag.width / 2 - 6, nameY + 4, 3, 0x888888);
    this.statusDot.setDepth(20);

    this.taskStatusText = scene.add
      .text(x, nameY + 12, "", {
        fontFamily: '"Press Start 2P", monospace',
        fontSize: "7px",
        color: "#facc15",
        backgroundColor: "rgba(0,0,0,0.8)",
        padding: { x: 4, y: 2 },
        align: "center",
      })
      .setOrigin(0.5, 0)
      .setDepth(20)
      .setVisible(false);

    this.bubble = new ChatBubble(scene);
    this.initEmoteSprite();
    this.initAvatarPortrait(avatarKey);

    const initialDelay = Phaser.Math.Between(WANDER_INITIAL_MIN, WANDER_INITIAL_MAX);
    this.initTimer = scene.time.delayedCall(initialDelay, () => {
      this.initTimer = null;
      this.scheduleWander();
    });
  }

  // ── Emote system ──────────────────────────────────────

  private initEmoteSprite() {
    if (!this.scene.textures.exists(EMOTE_SHEET_KEY)) return;

    this.emoteSprite = this.scene.add.sprite(
      this.sprite.x,
      this.sprite.y - FRAME_HEIGHT * EMOTE_Y_OFFSET,
      EMOTE_SHEET_KEY,
      0,
    );
    this.emoteSprite.setDepth(22);
    this.emoteSprite.setVisible(false);

    this.registerEmoteAnims();
  }

  private isCompactMobile() {
    return this.scene.scale.width <= 900;
  }

  private getAvatarLayout() {
    const compact = this.isCompactMobile();
    return compact
      ? { xOffset: -20, yOffset: -FRAME_HEIGHT / 2 - 18, scale: 0.15, alpha: 0.94 }
      : { xOffset: -10, yOffset: -FRAME_HEIGHT / 2 - 14, scale: 0.18, alpha: 0.97 };
  }

  private initAvatarPortrait(avatarKey?: string) {
    if (!avatarKey || !this.scene.textures.exists(avatarKey)) return;

    const layout = this.getAvatarLayout();
    this.avatarPortrait = this.scene.add.image(
      this.sprite.x + layout.xOffset,
      this.sprite.y + layout.yOffset,
      avatarKey,
    );
    this.avatarPortrait.setDepth(21);
    this.avatarPortrait.setScale(layout.scale);
    this.avatarPortrait.setAlpha(layout.alpha);
  }

  private registerEmoteAnims() {
    for (const def of EMOTE_ANIMS) {
      if (this.scene.anims.exists(def.key)) continue;
      const frames = def.frames.map((f) => ({ key: EMOTE_SHEET_KEY, frame: f }));
      this.scene.anims.create({
        key: def.key,
        frames,
        frameRate: def.frameRate,
        repeat: def.repeat,
      });
    }
  }

  showEmote(emoteKey: string) {
    if (!this.emoteSprite) return;
    if (this.currentEmoteKey === emoteKey) return;

    this.bubble.hide();
    this.emoteSprite.removeAllListeners("animationcomplete");

    this.currentEmoteKey = emoteKey;
    this.emoteSprite.setVisible(true);
    this.emoteSprite.play(emoteKey);

    const anim = EMOTE_ANIMS.find((a) => a.key === emoteKey);
    if (anim && anim.repeat >= 0) {
      this.emoteSprite.once("animationcomplete", () => {
        if (!this.emoteSprite) return;
        this.emoteSprite.setVisible(false);
        this.currentEmoteKey = null;
      });
    }
  }

  hideEmote() {
    if (!this.emoteSprite) return;
    this.emoteSprite.removeAllListeners("animationcomplete");
    this.emoteSprite.setVisible(false);
    this.emoteSprite.stop();
    this.currentEmoteKey = null;
  }

  // ── Animation registration ────────────────────────────

  private ensureAnims(scene: Phaser.Scene, spriteKey: string) {
    if (scene.anims.exists(`${spriteKey}:idle-down`)) return;

    buildSpriteFrames(scene, spriteKey);

    const idleAnims = makeAnims(spriteKey, "idle", 1, 8);
    const walkAnims = makeAnims(spriteKey, "walk", 2, 10);
    for (const anim of [...idleAnims, ...walkAnims]) {
      const frames: Phaser.Types.Animations.AnimationFrame[] = [];
      for (let i = anim.start; i <= anim.end; i++) {
        frames.push({ key: spriteKey, frame: i });
      }
      scene.anims.create({
        key: anim.key,
        frames,
        frameRate: anim.frameRate,
        repeat: anim.repeat,
      });
    }
  }

  // ── Status ────────────────────────────────────────────

  get status(): WorkerStatus {
    return this._status;
  }

  setStatus(status: WorkerStatus) {
    this._status = status;
    const colors: Record<WorkerStatus, number> = {
      idle: 0x888888,
      working: 0xfacc15,
      done: 0x22c55e,
      failed: 0xef4444,
    };
    this.statusDot.setFillStyle(colors[status]);

    if (status === "idle") {
      this.canWander = true;
      this.scheduleWander();
    } else if (status === "working") {
      this.stopIdleActivity();
      this.canWander = false;
    } else {
      this.canWander = false;
    }
  }

  private applyDeskFx(flags: AgentSignalFlag[]) {
    const priority = flags.includes("stuck_process")
      ? "stuck_process"
      : flags.includes("delayed_stream")
        ? "delayed_stream"
        : flags.includes("high_context")
          ? "high_context"
          : flags.includes("alert")
            ? "alert"
            : null;

    if (!priority) {
      this.deskPulse.setVisible(false);
      this.sprite.clearTint();
      this.nameTag.setBackgroundColor("rgba(0,0,0,0.7)");
      if (this.deskPulseTween) {
        this.deskPulseTween.stop();
        this.deskPulseTween = null;
      }
      return;
    }

    const palette: Record<AgentSignalFlag, { color: number; alpha: number; tag: string }> = {
      alert: { color: 0xfacc15, alpha: 0.26, tag: "rgba(250,204,21,0.28)" },
      high_context: { color: 0xfb923c, alpha: 0.3, tag: "rgba(251,146,60,0.3)" },
      delayed_stream: { color: 0x38bdf8, alpha: 0.28, tag: "rgba(56,189,248,0.3)" },
      stuck_process: { color: 0xef4444, alpha: 0.34, tag: "rgba(239,68,68,0.34)" },
    };
    const tone = palette[priority];
    this.deskPulse.setFillStyle(tone.color, tone.alpha);
    this.deskPulse.setVisible(true);
    this.sprite.setTint(tone.color);
    this.nameTag.setBackgroundColor(tone.tag);

    if (this.deskPulseTween) {
      this.deskPulseTween.stop();
      this.deskPulseTween = null;
    }
    this.deskPulse.setScale(1);
    this.deskPulseTween = this.scene.tweens.add({
      targets: this.deskPulse,
      scaleX: 1.18,
      scaleY: 1.18,
      alpha: Math.min(tone.alpha + 0.12, 0.5),
      duration: priority === "stuck_process" ? 380 : priority === "alert" ? 520 : 760,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });
  }

  applySeatRuntime(
    seat: Pick<SeatState, "status" | "taskSnippet" | "signalFlags" | "agentConfig">,
  ) {
    this.runtimeTaskSnippet = seat.taskSnippet ?? null;
    this.runtimeSignalFlags = seat.signalFlags ?? [];
    this.rosterKey =
      seat.agentConfig?.rosterKey ?? seat.agentConfig?.profile ?? seat.agentConfig?.telegramBot;

    if (seat.status === "failed") this.setStatus("failed");
    else if (seat.status === "done") this.setStatus("done");
    else if (seat.status === "running" || seat.status === "returning") this.setStatus("working");
    else this.setStatus("idle");

    this.applyDeskFx(this.runtimeSignalFlags);
  }

  // ── Delegated: Movement ───────────────────────────────

  navigateTo(x: number, y: number, facePoi?: { x: number; y: number }) {
    movNavigateTo(this, x, y, facePoi);
  }

  navigateHome() {
    movNavigateHome(this);
  }

  isAtHomePose() {
    return movIsAtHomePose(this);
  }

  // ── Delegated: Task management ────────────────────────

  assignTask(runId: string, taskMessage: string, onReady?: () => void) {
    taskAssignTask(this, runId, taskMessage, onReady);
  }

  completeTask() {
    taskCompleteTask(this);
  }

  failTask() {
    taskFailTask(this);
  }

  abortTask(runId: string) {
    return taskAbortTask(this, runId);
  }

  enqueueTask(runId: string, message: string, onReady?: () => void) {
    taskEnqueueTask(this, runId, message, onReady);
  }

  // ── Delegated: Idle behavior ──────────────────────────

  stopIdleActivity() {
    idleStopIdleActivity(this);
  }

  scheduleWander() {
    idleScheduleWander(this);
  }

  // ── Bubble ────────────────────────────────────────────

  showBubble(message: string, ttl = 5000) {
    this.hideEmote();
    const bubbleX = this.sprite.x;
    const bubbleY = this.sprite.y - FRAME_HEIGHT * BUBBLE_Y_OFFSET;
    this.bubble.show(message, bubbleX, bubbleY, ttl);
  }

  triggerSceneFx(fx: OfficeEventSceneFxSpec) {
    if (this.sceneBeaconTween) {
      this.sceneBeaconTween.stop();
      this.sceneBeaconTween = null;
    }

    this.sceneBeacon.setPosition(this.sprite.x, this.sprite.y + 10);
    this.sceneBeacon.setScale(1);
    this.sceneBeacon.setFillStyle(fx.color, fx.alpha);
    this.sceneBeacon.setStrokeStyle(2, fx.color, Math.min(fx.alpha + 0.14, 0.5));
    this.sceneBeacon.setAlpha(fx.alpha);
    this.sceneBeacon.setVisible(true);

    this.sceneBeaconTween = this.scene.tweens.add({
      targets: this.sceneBeacon,
      scaleX: fx.scale,
      scaleY: fx.scale,
      alpha: 0,
      duration: fx.duration,
      ease: "Sine.easeOut",
      yoyo: true,
      repeat: fx.repeats - 1,
      onComplete: () => {
        this.sceneBeacon.setVisible(false);
        this.sceneBeacon.setAlpha(1);
        this.sceneBeaconTween = null;
      },
    });
  }

  reactToOfficeEvent(event: OfficeEvent, ttl = 4500) {
    if (!shouldAnimateOfficeEventReaction(event)) return false;
    if (
      this._status !== "idle" ||
      this.assignedRunId ||
      this.taskQueue.length > 0 ||
      this.interactionLocked ||
      this.isAwayFromDesk()
    ) {
      return false;
    }

    if (this.officeReactionTimer) {
      this.officeReactionTimer.destroy();
      this.officeReactionTimer = null;
    }

    this.stopIdleActivity();
    this.canWander = false;
    this.interactionLocked = true;

    const reaction = getOfficeReactionWaypoint(this.homeX, this.homeY, this.initialFacing);
    this.onArrival = () => {
      this.showBubble(event.message ?? "Telegram activity", ttl);
      this.officeReactionTimer = this.scene.time.delayedCall(Math.max(1200, ttl), () => {
        this.officeReactionTimer = null;
        this.onArrival = () => {
          this.interactionLocked = false;
          this.canWander = true;
          this.scheduleWander();
        };
        this.navigateHome();
      });
    };
    this.navigateTo(reaction.x, reaction.y, reaction.faceTarget);
    return true;
  }

  reactToHandoffTarget(
    target: { x: number; y: number; faceTarget: { x: number; y: number } },
    message: string,
    ttl = 4500,
  ) {
    if (
      this._status !== "idle" ||
      this.assignedRunId ||
      this.taskQueue.length > 0 ||
      this.interactionLocked ||
      this.isAwayFromDesk()
    ) {
      return false;
    }

    if (this.officeReactionTimer) {
      this.officeReactionTimer.destroy();
      this.officeReactionTimer = null;
    }

    this.stopIdleActivity();
    this.canWander = false;
    this.interactionLocked = true;

    this.onArrival = () => {
      this.showBubble(message, ttl);
      this.officeReactionTimer = this.scene.time.delayedCall(Math.max(1200, ttl), () => {
        this.officeReactionTimer = null;
        this.onArrival = () => {
          this.interactionLocked = false;
          this.canWander = true;
          this.scheduleWander();
        };
        this.navigateHome();
      });
    };
    this.navigateTo(target.x, target.y, target.faceTarget);
    return true;
  }

  // ── Public helpers ────────────────────────────────────

  setPOIs(pois: POI[]) {
    this.pois = pois;
  }

  setPathfinder(pf: Pathfinder) {
    this.pathfinder = pf;
  }

  canInteract() {
    return !this.interactionLocked;
  }

  matchesRosterKey(rosterKey?: string) {
    return Boolean(rosterKey && this.rosterKey === rosterKey);
  }

  isAwayFromDesk() {
    return this.moveTarget !== null || this.isWandering || !this.isAtHomePose();
  }

  rebindAssignedRun(previousRunId: string, nextRunId: string) {
    if (this.assignedRunId === previousRunId) {
      this.assignedRunId = nextRunId;
    }
  }

  // ── Pause / Resume (boss proximity) ──────────────────

  pause() {
    if (this.paused) return;
    this.paused = true;
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    this.savedVx = body.velocity.x;
    this.savedVy = body.velocity.y;
    body.setVelocity(0, 0);

    const idleKey = `${this.spriteKey}:idle-${this.facing}`;
    if (this.sprite.anims.currentAnim?.key !== idleKey) {
      this.sprite.anims.play(idleKey);
    }
  }

  resume() {
    if (!this.paused) return;
    this.paused = false;
    if (this.moveTarget) {
      const body = this.sprite.body as Phaser.Physics.Arcade.Body;
      body.setVelocity(this.savedVx, this.savedVy);
    }
  }

  // ── Update (call from scene.update) ───────────────────

  update() {
    if (!this.paused) updateMovement(this);

    const compact = this.isCompactMobile();
    const nameY = this.sprite.y + FRAME_HEIGHT / 2 + 2;
    this.nameTag.setPosition(this.sprite.x, nameY);
    this.nameTag.setScale(compact ? 0.82 : 1);
    this.statusDot.setPosition(this.sprite.x - this.nameTag.width / 2 - 6, nameY + 4);

    const hasTask = this.assignedRunId || this.taskQueue.length > 0 || this.runtimeTaskSnippet;
    if (this.taskStatusText) {
      this.taskStatusText.setPosition(this.sprite.x, nameY + 12);
      if (!compact && hasTask) {
        const parts: string[] = [];
        const activeSnippet = this.currentTaskMessage ?? this.runtimeTaskSnippet;
        if (activeSnippet) {
          const maxChars = 20;
          const snip =
            activeSnippet.length > maxChars
              ? `${activeSnippet.slice(0, maxChars)}...`
              : activeSnippet;
          parts.push(`📋 ${snip}`);
        }
        if (this.taskQueue.length > 0) {
          parts.push(`Queue: ${this.taskQueue.length}`);
        }
        this.taskStatusText.setText(parts.join(" | "));
        this.taskStatusText.setVisible(true);
      } else {
        this.taskStatusText.setVisible(false);
      }
    }

    if (this.emoteSprite) {
      this.emoteSprite.setPosition(this.sprite.x, this.sprite.y - FRAME_HEIGHT * EMOTE_Y_OFFSET);
    }

    if (this.avatarPortrait) {
      if (compact) {
        this.avatarPortrait.setVisible(false);
      } else {
        const layout = this.getAvatarLayout();
        this.avatarPortrait.setVisible(true);
        this.avatarPortrait.setPosition(
          this.sprite.x + layout.xOffset,
          this.sprite.y + layout.yOffset,
        );
        this.avatarPortrait.setScale(layout.scale);
        this.avatarPortrait.setAlpha(layout.alpha);
      }
    }

    this.sceneBeacon.setPosition(this.sprite.x, this.sprite.y + 10);

    if (this.bubble) {
      this.bubble.updatePosition(this.sprite.x, this.sprite.y - FRAME_HEIGHT * BUBBLE_Y_OFFSET);
    }
  }

  // ── Cleanup ───────────────────────────────────────────

  destroy() {
    if (this.initTimer) {
      this.initTimer.destroy();
      this.initTimer = null;
    }
    this.interactionLocked = false;
    this.stopIdleActivity();
    if (this.taskVisualTimer) {
      this.taskVisualTimer.destroy();
      this.taskVisualTimer = null;
    }
    if (this.officeReactionTimer) {
      this.officeReactionTimer.destroy();
      this.officeReactionTimer = null;
    }
    if (this.deskPulseTween) {
      this.deskPulseTween.stop();
      this.deskPulseTween = null;
    }
    if (this.sceneBeaconTween) {
      this.sceneBeaconTween.stop();
      this.sceneBeaconTween = null;
    }
    if (this.emoteSprite) {
      this.emoteSprite.removeAllListeners();
      this.emoteSprite.destroy();
      this.emoteSprite = null;
    }
    if (this.avatarPortrait) {
      this.avatarPortrait.destroy();
      this.avatarPortrait = null;
    }
    this.deskPulse.destroy();
    this.sceneBeacon.destroy();
    this.sprite.destroy();
    this.nameTag.destroy();
    this.taskStatusText.destroy();
    this.statusDot.destroy();
    this.bubble.destroy();
    this.pathfinder = null;
    this.onArrival = null;
  }
}
