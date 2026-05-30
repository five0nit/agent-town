import { gameEvents } from "@/lib/events";
import {
  getOfficeHandoffWaypoint,
  resolveOfficeHandoffParticipants,
} from "@/lib/officeEventReactions";
import type { WorkerManager } from "./WorkerManager";
import type { InteractionManager } from "./InteractionManager";

/**
 * Wires up all gameEvents listeners that bridge HUD/store actions into the Phaser scene.
 * Returns a cleanup function that unsubscribes all listeners.
 */
export function initSceneEventBridge(
  workerManager: WorkerManager,
  interactionManager: InteractionManager,
  sessionBindings: Map<string, string>,
  setTerminalOpen: (open: boolean) => void,
): () => void {
  const unsubs: Array<() => void> = [];

  unsubs.push(
    gameEvents.on("seat-configs-updated", (seats) => {
      workerManager.syncWorkers(seats, (w) => interactionManager.clearIfNearest(w));
    }),
  );

  unsubs.push(
    gameEvents.on("task-assigned", (taskId, message, seatId, sessionKey) => {
      // Route by explicit seatId, or by session binding (session -> character), or find idle worker
      const boundSeatId = sessionKey ? sessionBindings.get(sessionKey) : undefined;
      const targetSeatId = seatId ?? boundSeatId;
      const worker = workerManager.findBySeatId(targetSeatId) ?? workerManager.findIdle();
      if (!worker) {
        gameEvents.emit("task-ready", taskId, message, seatId);
        return;
      }
      // Bind session to character when character gets the task
      if (sessionKey) sessionBindings.set(sessionKey, worker.seatId);
      gameEvents.emit("task-routed", taskId, worker.seatId, worker.label);
      // When routed to this worker (explicit seat or session-bound) and they're busy: queue on worker
      if (worker.status === "working" && worker.assignedRunId) {
        gameEvents.emit("task-staged", taskId, "queued", worker.seatId);
        worker.enqueueTask(taskId, message, () =>
          gameEvents.emit("task-ready", taskId, message, worker.seatId),
        );
        workerManager.runWorkerMap.set(taskId, worker);
        return;
      }

      if (worker.isAwayFromDesk()) {
        gameEvents.emit("task-staged", taskId, "returning", worker.seatId);
      }

      const ready = () => gameEvents.emit("task-ready", taskId, message, worker.seatId);
      worker.assignTask(taskId, message, ready);
      workerManager.runWorkerMap.set(taskId, worker);
    }),
  );

  unsubs.push(
    gameEvents.on("task-bound", (taskId, runId) => {
      const worker = workerManager.runWorkerMap.get(taskId);
      if (!worker) return;
      worker.rebindAssignedRun(taskId, runId);
      workerManager.runWorkerMap.delete(taskId);
      workerManager.runWorkerMap.set(runId, worker);
    }),
  );

  unsubs.push(
    gameEvents.on("task-bubble", (runId, text, ttl) => {
      const worker = workerManager.runWorkerMap.get(runId);
      if (worker) worker.showBubble(text, ttl ?? 5000);
    }),
  );

  unsubs.push(
    gameEvents.on("agent-bubble", (seatId, text, ttl) => {
      const worker = workerManager.findBySeatId(seatId);
      if (worker) worker.showBubble(text, ttl ?? 5000);
    }),
  );

  unsubs.push(
    gameEvents.on("agent-react", (seatId, event, ttl) => {
      const worker = workerManager.findBySeatId(seatId);
      if (!worker) return;

      const handoff = resolveOfficeHandoffParticipants(event);
      if (handoff) {
        const fromWorker = workerManager.findByRosterKey(handoff.fromRosterKey);
        const toWorker = workerManager.findByRosterKey(handoff.toRosterKey) ?? worker;
        if (fromWorker && toWorker && fromWorker.seatId !== toWorker.seatId) {
          const target = getOfficeHandoffWaypoint(
            toWorker.homeX,
            toWorker.homeY,
            toWorker.initialFacing,
          );
          const reacted = fromWorker.reactToHandoffTarget(
            target,
            event.message ?? "Telegram handoff",
            ttl ?? 4500,
          );
          if (reacted) {
            toWorker.showEmote("emote:alert");
            return;
          }
        }
      }

      const reacted = worker.reactToOfficeEvent(event, ttl ?? 4500);
      if (!reacted) worker.showBubble(event.message ?? "Telegram activity", ttl ?? 4500);
    }),
  );

  unsubs.push(
    gameEvents.on("agent-scene-fx", (seatId, fx) => {
      const worker = workerManager.findBySeatId(seatId);
      if (worker) worker.triggerSceneFx(fx);
    }),
  );

  unsubs.push(
    gameEvents.on("agent-emote", (seatId, emoteKey) => {
      const worker = workerManager.findBySeatId(seatId);
      if (worker) worker.showEmote(emoteKey);
    }),
  );

  unsubs.push(
    gameEvents.on("agent-emote-clear", (seatId) => {
      const worker = workerManager.findBySeatId(seatId);
      if (worker) worker.hideEmote();
    }),
  );

  unsubs.push(
    gameEvents.on("task-completed", (runId) => {
      const worker = workerManager.runWorkerMap.get(runId);
      if (worker) {
        worker.completeTask();
        workerManager.runWorkerMap.delete(runId);
      }
    }),
  );

  unsubs.push(
    gameEvents.on("task-failed", (runId) => {
      const worker = workerManager.runWorkerMap.get(runId);
      if (worker) {
        worker.failTask();
        workerManager.runWorkerMap.delete(runId);
      }
    }),
  );

  unsubs.push(
    gameEvents.on("task-aborted", (runId) => {
      const worker = workerManager.runWorkerMap.get(runId);
      if (!worker) return;
      if (worker.abortTask(runId)) {
        workerManager.runWorkerMap.delete(runId);
      }
    }),
  );

  unsubs.push(
    gameEvents.on("subagent-assigned", (runId, _parentRunId, label, seatId?) => {
      const worker = seatId
        ? (workerManager.findBySeatId(seatId) ?? workerManager.findIdle())
        : workerManager.findIdle();
      if (!worker) return;
      worker.assignTask(runId, `[Sub] ${label}`);
      workerManager.runWorkerMap.set(runId, worker);
    }),
  );

  unsubs.push(
    gameEvents.on("terminal-closed", () => {
      setTerminalOpen(false);
    }),
  );

  return () => {
    for (const unsub of unsubs) unsub();
  };
}
