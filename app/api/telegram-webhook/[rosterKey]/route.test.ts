import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const officeEventStoreMocks = vi.hoisted(() => ({
  appendOfficeEvent: vi.fn(),
}));

vi.mock("@/lib/officeEventStore", () => ({
  appendOfficeEvent: officeEventStoreMocks.appendOfficeEvent,
}));

import { GET, HEAD, POST, dynamic, runtime } from "./route";

describe("/api/telegram-webhook/[rosterKey]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    officeEventStoreMocks.appendOfficeEvent.mockImplementation(async (event) => ({ ...event }));
  });

  it("uses node runtime and force-dynamic mode", () => {
    expect(runtime).toBe("nodejs");
    expect(dynamic).toBe("force-dynamic");
  });

  it("exposes a readiness GET for stable ingress checks", async () => {
    const response = await GET(
      new NextRequest("http://localhost:3000/api/telegram-webhook/pb1-hermes-local", {
        method: "GET",
      }),
      { params: Promise.resolve({ rosterKey: "pb1-hermes-local" }) },
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      ready: true,
      ingress: "telegram-webhook",
      rosterKey: "pb1-hermes-local",
    });
  });

  it("mirrors readiness status on HEAD for lightweight ingress probes", async () => {
    const response = await HEAD(
      new NextRequest("http://localhost:3000/api/telegram-webhook/pb1-hermes-local", {
        method: "HEAD",
      }),
      { params: Promise.resolve({ rosterKey: "pb1-hermes-local" }) },
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("");
  });

  it("rejects requests with the wrong Telegram secret token", async () => {
    vi.stubEnv("TELEGRAM_AGENT_OFFICE_TELEGRAM_WEBHOOK_SECRET", "topsecret");

    const response = await POST(
      new NextRequest("http://localhost:3000/api/telegram-webhook/pb1-hermes-local", {
        method: "POST",
        body: JSON.stringify({
          update_id: 1,
          message: { message_id: 2, date: 1748582400, text: "hello" },
        }),
        headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": "wrong" },
      }),
      { params: Promise.resolve({ rosterKey: "pb1-hermes-local" }) },
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: "Unauthorized Telegram webhook.",
    });
    expect(officeEventStoreMocks.appendOfficeEvent).not.toHaveBeenCalled();
  });

  it("fails closed in production when the webhook secret is missing", async () => {
    vi.stubEnv("NODE_ENV", "production");

    const response = await POST(
      new NextRequest("http://localhost:3000/api/telegram-webhook/pb1-hermes-local", {
        method: "POST",
        body: JSON.stringify({
          update_id: 1,
          message: { message_id: 2, date: 1748582400, text: "hello" },
        }),
        headers: { "content-type": "application/json" },
      }),
      { params: Promise.resolve({ rosterKey: "pb1-hermes-local" }) },
    );

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error:
        "Missing TELEGRAM_AGENT_OFFICE_TELEGRAM_WEBHOOK_SECRET for production webhook ingress.",
    });
    expect(officeEventStoreMocks.appendOfficeEvent).not.toHaveBeenCalled();
  });

  it("returns 404 for unknown roster keys", async () => {
    const response = await POST(
      new NextRequest("http://localhost:3000/api/telegram-webhook/not-real", {
        method: "POST",
        body: JSON.stringify({ update_id: 1 }),
        headers: { "content-type": "application/json" },
      }),
      { params: Promise.resolve({ rosterKey: "not-real" }) },
    );

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: "Unknown Telegram roster key: not-real.",
    });
  });

  it("maps alias-addressed Telegram messages into appended mention office events", async () => {
    const response = await POST(
      new NextRequest("http://localhost:3000/api/telegram-webhook/pb1-hermes-local", {
        method: "POST",
        body: JSON.stringify({
          update_id: 77,
          message: {
            message_id: 9001,
            date: 1748582400,
            text: "Backup please inspect the webhook lane",
            from: { id: 11, username: "mike" },
            chat: { id: -100123, type: "group", title: "AI Swarm" },
          },
        }),
        headers: { "content-type": "application/json" },
      }),
      { params: Promise.resolve({ rosterKey: "pb1-hermes-local" }) },
    );

    expect(officeEventStoreMocks.appendOfficeEvent).toHaveBeenCalledTimes(2);
    expect(officeEventStoreMocks.appendOfficeEvent).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        id: "telegram-webhook:pb1-hermes-local:msg:77",
        kind: "telegram_mention",
        status: "active",
        rosterKey: "pb1-hermes-local",
        actorLabel: "pB1",
        telegramBot: "@Backupmik3bot",
        profile: "pB1",
        lane: "Hermes",
        chatLabel: "AI Swarm",
        message: "Inbox · Backup please inspect the webhook lane",
        metadata: expect.objectContaining({
          addressedToCurrentRoster: true,
          addressedByAlias: true,
        }),
      }),
    );
    expect(officeEventStoreMocks.appendOfficeEvent).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        id: "telegram-webhook:pb1-hermes-local:wait:77",
        kind: "agent_waiting",
        status: "waiting",
        message: "Thinking · Backup please inspect the webhook lane",
      }),
    );
    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toMatchObject({
      ok: true,
      ignored: false,
      events: expect.any(Array),
    });
  });

  it("maps explicit roster bot mentions into telegram_mention events", async () => {
    const response = await POST(
      new NextRequest("http://localhost:3000/api/telegram-webhook/pb1-hermes-local", {
        method: "POST",
        body: JSON.stringify({
          update_id: 78,
          message: {
            message_id: 9002,
            date: 1748582401,
            text: "Can @Backupmik3bot review the queue?",
            from: { id: 12, username: "mike" },
            chat: { id: -100123, type: "group", title: "AI Swarm" },
          },
        }),
        headers: { "content-type": "application/json" },
      }),
      { params: Promise.resolve({ rosterKey: "pb1-hermes-local" }) },
    );

    expect(officeEventStoreMocks.appendOfficeEvent).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        id: "telegram-webhook:pb1-hermes-local:msg:78",
        kind: "telegram_mention",
        message: "Inbox · Can @Backupmik3bot review the queue?",
        metadata: expect.objectContaining({
          mentionedTelegramBots: ["@backupmik3bot"],
          mentionedRosterKeys: ["pb1-hermes-local"],
          addressedToCurrentRoster: true,
        }),
      }),
    );
    expect(response.status).toBe(201);
  });

  it("maps clear handoff phrasing into telegram_handoff events", async () => {
    const response = await POST(
      new NextRequest("http://localhost:3000/api/telegram-webhook/pb1-hermes-local", {
        method: "POST",
        body: JSON.stringify({
          update_id: 79,
          message: {
            message_id: 9003,
            date: 1748582402,
            text: "@Backupmik3bot take this incident",
            from: { id: 13, username: "mike" },
            chat: { id: -100123, type: "group", title: "AI Swarm" },
          },
        }),
        headers: { "content-type": "application/json" },
      }),
      { params: Promise.resolve({ rosterKey: "pb1-hermes-local" }) },
    );

    expect(officeEventStoreMocks.appendOfficeEvent).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        id: "telegram-webhook:pb1-hermes-local:msg:79",
        kind: "telegram_handoff",
        message: "Inbox · @Backupmik3bot take this incident",
        metadata: expect.objectContaining({
          mentionedTelegramBots: ["@backupmik3bot"],
          mentionedRosterKeys: ["pb1-hermes-local"],
          addressedToCurrentRoster: true,
          handoffToRosterKey: "pb1-hermes-local",
        }),
      }),
    );
    expect(response.status).toBe(201);
  });

  it("preserves bot-to-bot handoff participant metadata for scene reactions", async () => {
    const response = await POST(
      new NextRequest("http://localhost:3000/api/telegram-webhook/pb1-hermes-local", {
        method: "POST",
        body: JSON.stringify({
          update_id: 79_1,
          message: {
            message_id: 9003,
            date: 1748582402,
            text: "@Backupmik3bot take this incident",
            from: { id: 13, username: "Miketest4bot" },
            chat: { id: -100123, type: "group", title: "AI Swarm" },
          },
        }),
        headers: { "content-type": "application/json" },
      }),
      { params: Promise.resolve({ rosterKey: "pb1-hermes-local" }) },
    );

    expect(officeEventStoreMocks.appendOfficeEvent).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        kind: "telegram_handoff",
        metadata: expect.objectContaining({
          handoffFromRosterKey: "pb0-openclaw-local",
          handoffToRosterKey: "pb1-hermes-local",
        }),
      }),
    );
    expect(response.status).toBe(201);
  });

  it("maps callback queries into callback events", async () => {
    const response = await POST(
      new NextRequest("http://localhost:3000/api/telegram-webhook/pb1-hermes-local", {
        method: "POST",
        body: JSON.stringify({
          update_id: 55,
          callback_query: {
            id: "cb-1",
            data: "ack:incident",
            from: { id: 14, username: "mike" },
            message: {
              message_id: 9004,
              date: 1748582403,
              text: "Choose lane",
              chat: { id: -100123, type: "group", title: "AI Swarm" },
            },
          },
        }),
        headers: { "content-type": "application/json" },
      }),
      { params: Promise.resolve({ rosterKey: "pb1-hermes-local" }) },
    );

    expect(response.status).toBe(201);
    expect(officeEventStoreMocks.appendOfficeEvent).toHaveBeenCalledTimes(2);
    expect(officeEventStoreMocks.appendOfficeEvent).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        id: "telegram-webhook:pb1-hermes-local:callback:55",
        kind: "telegram_callback",
        message: "Button · ack:incident",
      }),
    );
    await expect(response.json()).resolves.toMatchObject({
      ok: true,
      ignored: false,
      events: expect.any(Array),
    });
  });

  it("maps private slash commands into telegram_command events", async () => {
    const response = await POST(
      new NextRequest("http://localhost:3000/api/telegram-webhook/pb1-hermes-local", {
        method: "POST",
        body: JSON.stringify({
          update_id: 56,
          message: {
            message_id: 9005,
            date: 1748582404,
            text: "/status lane 1",
            from: { id: 15, username: "mike" },
            chat: { id: 1378707550, type: "private", first_name: "Mike" },
          },
        }),
        headers: { "content-type": "application/json" },
      }),
      { params: Promise.resolve({ rosterKey: "pb1-hermes-local" }) },
    );

    expect(response.status).toBe(201);
    expect(officeEventStoreMocks.appendOfficeEvent).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        id: "telegram-webhook:pb1-hermes-local:msg:56",
        kind: "telegram_command",
        chatLabel: "Mike",
      }),
    );
  });

  it("returns ignored=true for empty webhook content", async () => {
    const response = await POST(
      new NextRequest("http://localhost:3000/api/telegram-webhook/pb1-hermes-local", {
        method: "POST",
        body: JSON.stringify({
          update_id: 57,
          message: { message_id: 9006, date: 1748582405, text: "   " },
        }),
        headers: { "content-type": "application/json" },
      }),
      { params: Promise.resolve({ rosterKey: "pb1-hermes-local" }) },
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      ignored: true,
      reason: "unsupported_or_empty_update",
    });
    expect(officeEventStoreMocks.appendOfficeEvent).not.toHaveBeenCalled();
  });

  it("returns 400 for malformed JSON or invalid update metadata", async () => {
    const malformed = await POST(
      new NextRequest("http://localhost:3000/api/telegram-webhook/pb1-hermes-local", {
        method: "POST",
        body: "{",
        headers: { "content-type": "application/json" },
      }),
      { params: Promise.resolve({ rosterKey: "pb1-hermes-local" }) },
    );
    expect(malformed.status).toBe(400);

    const invalid = await POST(
      new NextRequest("http://localhost:3000/api/telegram-webhook/pb1-hermes-local", {
        method: "POST",
        body: JSON.stringify({ update_id: "bad", message: { text: "hello" } }),
        headers: { "content-type": "application/json" },
      }),
      { params: Promise.resolve({ rosterKey: "pb1-hermes-local" }) },
    );
    expect(invalid.status).toBe(400);
    await expect(invalid.json()).resolves.toEqual({
      ok: false,
      error: "Telegram webhook update_id must be numeric when present.",
    });
  });
});
