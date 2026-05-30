import { afterEach, describe, expect, it, vi } from "vitest";
import { initSceneEventBridge } from "../SceneEventBridge";
import { gameEvents } from "@/lib/events";
import type { OfficeEventSceneFxSpec } from "@/lib/officeEventSceneFx";

const noop = () => {};

describe("SceneEventBridge", () => {
  const cleanups: Array<() => void> = [];

  afterEach(() => {
    while (cleanups.length) {
      cleanups.pop()?.();
    }
  });

  it("routes transient seat-local scene fx to the matching worker", () => {
    const worker = {
      triggerSceneFx: vi.fn(),
    };
    const workerManager = {
      runWorkerMap: new Map(),
      syncWorkers: vi.fn(),
      findBySeatId: vi.fn((seatId?: string) => (seatId === "seat-1" ? worker : null)),
      findIdle: vi.fn(() => null),
      findByRosterKey: vi.fn(() => null),
    };
    const interactionManager = {
      clearIfNearest: vi.fn(),
    };
    const cleanup = initSceneEventBridge(
      workerManager as never,
      interactionManager as never,
      new Map(),
      noop,
    );
    cleanups.push(cleanup);

    const fx: OfficeEventSceneFxSpec = {
      kind: "warning_beacon",
      color: 0xf59e0b,
      alpha: 0.28,
      duration: 220,
      scale: 1.42,
      repeats: 3,
    };

    gameEvents.emit("agent-scene-fx", "seat-1", fx);
    gameEvents.emit("agent-scene-fx", "seat-missing", fx);

    expect(workerManager.findBySeatId).toHaveBeenCalledWith("seat-1");
    expect(worker.triggerSceneFx).toHaveBeenCalledTimes(1);
    expect(worker.triggerSceneFx).toHaveBeenCalledWith(fx);
  });
});
