import * as Phaser from "phaser";
import { InteractionMenu, type MenuOption } from "../entities/InteractionMenu";
import { Worker } from "../entities/Worker";
import { Player } from "../entities/Player";
import { gameEvents } from "@/lib/events";
import { INTERACT_DISTANCE } from "@/lib/constants";
import type { WorkerManager } from "./WorkerManager";
import type { CameraController } from "./CameraController";

export class InteractionManager {
  private scene: Phaser.Scene;
  private player: Player;
  private workerManager: WorkerManager;
  private cameraController: CameraController;

  interactionMenu!: InteractionMenu;
  nearestWorker: Worker | null = null;
  menuOpen = false;

  constructor(
    scene: Phaser.Scene,
    player: Player,
    workerManager: WorkerManager,
    cameraController: CameraController,
  ) {
    this.scene = scene;
    this.player = player;
    this.workerManager = workerManager;
    this.cameraController = cameraController;
  }

  initInteractionUI() {
    this.interactionMenu = new InteractionMenu(this.scene);
    this.interactionMenu.onClose = () => {
      this.menuOpen = false;
      this.cameraController.resumeCameraFollow();
    };
  }

  findNearestWorker(): Worker | null {
    let nearest: Worker | null = null;
    let minDist = Infinity;

    for (const worker of this.workerManager.workers) {
      if (!worker.canInteract()) continue;
      const dist = Phaser.Math.Distance.Between(
        this.player.sprite.x,
        this.player.sprite.y,
        worker.sprite.x,
        worker.sprite.y,
      );
      if (dist < INTERACT_DISTANCE && dist < minDist) {
        minDist = dist;
        nearest = worker;
      }
    }
    return nearest;
  }

  openWorkerMenu(worker: Worker) {
    this.menuOpen = true;

    const isWorking = worker.status === "working";
    const isIdle = worker.status === "idle" || worker.status === "done";

    const options: MenuOption[] = [
      {
        label: "Assign Task",
        enabled: true,
        action: () => {
          this.menuOpen = false;
          if (isIdle) {
            gameEvents.emit("open-terminal", worker.seatId);
          } else {
            gameEvents.emit("open-terminal-queue", worker.seatId);
          }
        },
      },
      {
        label: "New Session",
        enabled: true,
        action: () => {
          this.menuOpen = false;
          gameEvents.emit("new-session-for-seat", worker.seatId);
        },
      },
      {
        label: "Session History",
        enabled: true,
        action: () => {
          this.menuOpen = false;
          gameEvents.emit("open-session-history", worker.seatId);
        },
      },
      {
        label: "Stop Task",
        enabled: isWorking,
        action: () => {
          this.menuOpen = false;
          if (worker.assignedRunId) {
            gameEvents.emit("stop-task", worker.assignedRunId, worker.seatId);
          }
        },
      },
      {
        label: "Cancel",
        enabled: true,
        action: () => {
          this.menuOpen = false;
        },
      },
    ];

    if (worker.taskQueue.length > 0) {
      options.splice(2, 0, {
        label: `Queue (${worker.taskQueue.length})`,
        enabled: false,
        action: () => {},
      });
    }

    this.interactionMenu.show(worker.sprite.x, worker.sprite.y, options);
  }

  /** Run proximity detection in the update loop without showing the old prompt. */
  updateProximity(): boolean {
    const nearest = this.findNearestWorker();

    if (nearest !== this.nearestWorker) {
      if (this.nearestWorker) this.nearestWorker.resume();
      this.nearestWorker = nearest;
    }

    if (nearest) {
      nearest.pause();
    }

    return false;
  }

  /** Clear nearest if it matches the given worker (used during sync cleanup). */
  clearIfNearest(worker: Worker) {
    if (this.nearestWorker === worker) this.nearestWorker = null;
  }

  destroy() {
    this.interactionMenu?.destroy();
    this.nearestWorker = null;
  }
}
