import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const officeEventStoreMocks = vi.hoisted(() => ({
  appendOfficeEvent: vi.fn(),
  readOfficeEvents: vi.fn(),
  getOfficeEventLogPath: vi.fn(),
  getOfficeEventSourcePaths: vi.fn(),
}));

const officeConfigMocks = vi.hoisted(() => ({
  loadOfficeConfig: vi.fn(),
  getOfficeConfigPath: vi.fn(),
}));

vi.mock("@/lib/officeEventStore", () => ({
  appendOfficeEvent: officeEventStoreMocks.appendOfficeEvent,
  readOfficeEvents: officeEventStoreMocks.readOfficeEvents,
  getOfficeEventLogPath: officeEventStoreMocks.getOfficeEventLogPath,
  getOfficeEventSourcePaths: officeEventStoreMocks.getOfficeEventSourcePaths,
}));

vi.mock("@/lib/officeConfig", () => ({
  loadOfficeConfig: officeConfigMocks.loadOfficeConfig,
  getOfficeConfigPath: officeConfigMocks.getOfficeConfigPath,
}));

import { GET, POST } from "./route";

describe("/api/office-events", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    officeEventStoreMocks.readOfficeEvents.mockResolvedValue([
      { id: "evt-1", ts: "2026-05-29T07:00:00.000Z" },
    ]);
    officeEventStoreMocks.getOfficeEventLogPath.mockReturnValue("/tmp/office-events.jsonl");
    officeEventStoreMocks.getOfficeEventSourcePaths.mockResolvedValue({
      manual: "/tmp/office-events.jsonl",
    });
    officeConfigMocks.loadOfficeConfig.mockResolvedValue({
      thresholds: { highContextRatio: 0.9 },
      contextSources: [],
    });
    officeConfigMocks.getOfficeConfigPath.mockReturnValue("/tmp/config.json");
    officeEventStoreMocks.appendOfficeEvent.mockResolvedValue({
      id: "evt-2",
      kind: "agent_status",
      status: "active",
    });
  });

  it("clamps oversized GET limits and returns telemetry metadata", async () => {
    const response = await GET(
      new NextRequest(
        "http://localhost:3000/api/office-events?since=2026-05-29T07:00:00.000Z&limit=9999",
      ),
    );

    expect(officeEventStoreMocks.readOfficeEvents).toHaveBeenCalledWith({
      since: "2026-05-29T07:00:00.000Z",
      limit: 500,
    });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      events: [{ id: "evt-1", ts: "2026-05-29T07:00:00.000Z" }],
      logPath: "/tmp/office-events.jsonl",
      configPath: "/tmp/config.json",
      sources: { manual: "/tmp/office-events.jsonl" },
      config: { thresholds: { highContextRatio: 0.9 }, contextSources: [] },
    });
  });

  it("clamps undersized GET limits to one event", async () => {
    const response = await GET(
      new NextRequest(
        "http://localhost:3000/api/office-events?since=2026-05-29T07:00:00.000Z&limit=0",
      ),
    );

    expect(officeEventStoreMocks.readOfficeEvents).toHaveBeenCalledWith({
      since: "2026-05-29T07:00:00.000Z",
      limit: 1,
    });
    expect(response.status).toBe(200);
  });

  it("falls back to the default GET limit when the query is not numeric", async () => {
    const response = await GET(
      new NextRequest("http://localhost:3000/api/office-events?limit=not-a-number"),
    );

    expect(officeEventStoreMocks.readOfficeEvents).toHaveBeenCalledWith({
      since: undefined,
      limit: 100,
    });
    expect(response.status).toBe(200);
  });

  it("hides runtime metadata by default in production", async () => {
    vi.stubEnv("NODE_ENV", "production");

    const response = await GET(new NextRequest("http://localhost:3000/api/office-events?limit=5"));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      events: [{ id: "evt-1", ts: "2026-05-29T07:00:00.000Z" }],
    });
    expect(officeEventStoreMocks.getOfficeEventSourcePaths).not.toHaveBeenCalled();
    expect(officeConfigMocks.loadOfficeConfig).not.toHaveBeenCalled();
  });

  it("can re-enable runtime metadata in production via env", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("TELEGRAM_AGENT_OFFICE_EXPOSE_RUNTIME_METADATA", "true");

    const response = await GET(new NextRequest("http://localhost:3000/api/office-events?limit=5"));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      events: [{ id: "evt-1", ts: "2026-05-29T07:00:00.000Z" }],
      logPath: "/tmp/office-events.jsonl",
      configPath: "/tmp/config.json",
      sources: { manual: "/tmp/office-events.jsonl" },
      config: { thresholds: { highContextRatio: 0.9 }, contextSources: [] },
    });
  });

  it("returns 201 for a valid POST payload", async () => {
    const response = await POST(
      new NextRequest("http://localhost:3000/api/office-events", {
        method: "POST",
        body: JSON.stringify({ kind: "agent_status", actorLabel: "Backup", message: "Working" }),
        headers: { "content-type": "application/json" },
      }),
    );

    expect(officeEventStoreMocks.appendOfficeEvent).toHaveBeenCalledWith({
      kind: "agent_status",
      status: undefined,
      id: undefined,
      ts: undefined,
      source: undefined,
      seatId: undefined,
      rosterKey: undefined,
      actorLabel: "Backup",
      telegramBot: undefined,
      profile: undefined,
      lane: undefined,
      chatLabel: undefined,
      message: "Working",
      metadata: undefined,
    });
    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      event: { id: "evt-2", kind: "agent_status", status: "active" },
    });
  });

  it("returns 401 for POST requests without the configured bearer token", async () => {
    vi.stubEnv("TELEGRAM_AGENT_OFFICE_EVENT_API_TOKEN", "secret-token");

    const response = await POST(
      new NextRequest("http://localhost:3000/api/office-events", {
        method: "POST",
        body: JSON.stringify({ kind: "agent_status", actorLabel: "Backup", message: "Working" }),
        headers: { "content-type": "application/json" },
      }),
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: "Unauthorized office event writer.",
    });
    expect(officeEventStoreMocks.appendOfficeEvent).not.toHaveBeenCalled();
  });

  it("accepts POST requests with the configured bearer token", async () => {
    vi.stubEnv("TELEGRAM_AGENT_OFFICE_EVENT_API_TOKEN", "secret-token");

    const response = await POST(
      new NextRequest("http://localhost:3000/api/office-events", {
        method: "POST",
        body: JSON.stringify({ kind: "agent_status", actorLabel: "Backup", message: "Working" }),
        headers: {
          "content-type": "application/json",
          authorization: "Bearer secret-token",
        },
      }),
    );

    expect(response.status).toBe(201);
    expect(officeEventStoreMocks.appendOfficeEvent).toHaveBeenCalledOnce();
  });

  it("returns 400 for malformed JSON", async () => {
    const response = await POST(
      new NextRequest("http://localhost:3000/api/office-events", {
        method: "POST",
        body: "{",
        headers: { "content-type": "application/json" },
      }),
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ ok: false });
    expect(officeEventStoreMocks.appendOfficeEvent).not.toHaveBeenCalled();
  });

  it("returns 400 for non-object POST bodies", async () => {
    const response = await POST(
      new NextRequest("http://localhost:3000/api/office-events", {
        method: "POST",
        body: JSON.stringify(["telegram_message"]),
        headers: { "content-type": "application/json" },
      }),
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: "Office event body must be a JSON object.",
    });
    expect(officeEventStoreMocks.appendOfficeEvent).not.toHaveBeenCalled();
  });

  it("returns 400 for invalid office event kinds", async () => {
    const response = await POST(
      new NextRequest("http://localhost:3000/api/office-events", {
        method: "POST",
        body: JSON.stringify({ kind: "not_real" }),
        headers: { "content-type": "application/json" },
      }),
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error:
        "Office event kind must be one of: telegram_message, telegram_direct_message, telegram_command, telegram_callback, telegram_mention, telegram_handoff, agent_context, agent_status, agent_waiting, agent_idle, agent_warning, agent_error.",
    });
    expect(officeEventStoreMocks.appendOfficeEvent).not.toHaveBeenCalled();
  });

  it("returns 400 for invalid office event statuses", async () => {
    const response = await POST(
      new NextRequest("http://localhost:3000/api/office-events", {
        method: "POST",
        body: JSON.stringify({ kind: "agent_status", status: "busy" }),
        headers: { "content-type": "application/json" },
      }),
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: "Office event status must be one of: active, idle, waiting, warning, error.",
    });
    expect(officeEventStoreMocks.appendOfficeEvent).not.toHaveBeenCalled();
  });
});
