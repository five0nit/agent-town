import { describe, expect, it } from "vitest";
import {
  officeEventsFromTelegramWebhook,
  TelegramWebhookValidationError,
} from "@/lib/telegramWebhookOfficeAdapter";
import { findTelegramRosterEntry } from "@/lib/telegramRoster";

const roster = findTelegramRosterEntry("pb1-hermes-local");
if (!roster) throw new Error("Expected pb1-hermes-local roster entry for tests.");

describe("telegramWebhookOfficeAdapter", () => {
  it("maps alias-addressed Telegram messages into richer mention office events", () => {
    const events = officeEventsFromTelegramWebhook(
      {
        update_id: 42,
        message: {
          message_id: 1001,
          date: 1748582400,
          text: "Backup please check the failing HUD status lane",
          from: { id: 88, username: "mike", first_name: "Mike" },
          chat: { id: -100123, type: "group", title: "AI Swarm" },
        },
      },
      roster,
    );

    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({
      id: "telegram-webhook:pb1-hermes-local:msg:42",
      kind: "telegram_mention",
      status: "active",
      source: "telegram-webhook:pb1-hermes-local",
      rosterKey: "pb1-hermes-local",
      actorLabel: "pB1",
      telegramBot: "@Backupmik3bot",
      profile: "pB1",
      lane: "Hermes",
      chatLabel: "AI Swarm",
      message: "Inbox · Backup please check the failing HUD status lane",
      metadata: expect.objectContaining({
        direction: "inbound",
        updateId: 42,
        messageId: 1001,
        chatId: -100123,
        chatType: "group",
        fromId: 88,
        fromUsername: "mike",
        fromLabel: "@mike",
        addressedToCurrentRoster: true,
        addressedByAlias: true,
        webhookKind: "message",
      }),
    });
    expect(events[1]).toMatchObject({
      id: "telegram-webhook:pb1-hermes-local:wait:42",
      kind: "agent_waiting",
      status: "waiting",
      message: "Thinking · Backup please check the failing HUD status lane",
      metadata: expect.objectContaining({
        derivedFrom: "telegram-webhook:pb1-hermes-local:msg:42",
      }),
    });
  });

  it("classifies explicit mentions of the current roster bot as telegram_mention", () => {
    const events = officeEventsFromTelegramWebhook(
      {
        update_id: 43,
        message: {
          message_id: 1002,
          date: 1748582401,
          text: "Can @Backupmik3bot review this deployment?",
          entities: [{ type: "mention", offset: 4, length: 14 }],
          from: { id: 89, username: "mike" },
          chat: { id: -100123, type: "group", title: "AI Swarm" },
        },
      },
      roster,
    );

    expect(events[0]).toMatchObject({
      id: "telegram-webhook:pb1-hermes-local:msg:43",
      kind: "telegram_mention",
      message: "Inbox · Can @Backupmik3bot review this deployment?",
      metadata: expect.objectContaining({
        mentionedTelegramBots: ["@backupmik3bot"],
        mentionedRosterKeys: ["pb1-hermes-local"],
        addressedToCurrentRoster: true,
      }),
    });
    expect(events[1]).toMatchObject({
      id: "telegram-webhook:pb1-hermes-local:wait:43",
      kind: "agent_waiting",
      metadata: expect.objectContaining({
        derivedFrom: "telegram-webhook:pb1-hermes-local:msg:43",
        addressedToCurrentRoster: true,
      }),
    });
  });

  it("treats text_mention entities for roster bots as telegram_mention events", () => {
    const events = officeEventsFromTelegramWebhook(
      {
        update_id: 43_1,
        message: {
          message_id: 1002,
          date: 1748582401,
          text: "Can Backup review this deployment?",
          entities: [
            {
              type: "text_mention",
              offset: 4,
              length: 6,
              user: { id: 7, username: "Backupmik3bot" },
            },
          ],
          from: { id: 89, username: "mike" },
          chat: { id: -100123, type: "group", title: "AI Swarm" },
        },
      },
      roster,
    );

    expect(events[0]).toMatchObject({
      kind: "telegram_mention",
      metadata: expect.objectContaining({
        mentionedTelegramBots: ["@backupmik3bot"],
        mentionedRosterKeys: ["pb1-hermes-local"],
        addressedToCurrentRoster: true,
      }),
    });
  });

  it("classifies obvious handoff phrasing to the current roster bot as telegram_handoff", () => {
    const events = officeEventsFromTelegramWebhook(
      {
        update_id: 44,
        message: {
          message_id: 1003,
          date: 1748582402,
          text: "handoff to @Backupmik3bot for the webhook incident",
          from: { id: 90, username: "mike" },
          chat: { id: -100123, type: "group", title: "AI Swarm" },
        },
      },
      roster,
    );

    expect(events[0]).toMatchObject({
      id: "telegram-webhook:pb1-hermes-local:msg:44",
      kind: "telegram_handoff",
      message: "Inbox · handoff to @Backupmik3bot for the webhook incident",
      metadata: expect.objectContaining({
        mentionedTelegramBots: ["@backupmik3bot"],
        mentionedRosterKeys: ["pb1-hermes-local"],
        addressedToCurrentRoster: true,
        handoffToRosterKey: "pb1-hermes-local",
      }),
    });
  });

  it("captures sender and target roster keys for bot-to-bot handoffs", () => {
    const events = officeEventsFromTelegramWebhook(
      {
        update_id: 44_1,
        message: {
          message_id: 1003,
          date: 1748582402,
          text: "@Backupmik3bot take this incident",
          from: { id: 95, username: "Miketest4bot" },
          chat: { id: -100123, type: "group", title: "AI Swarm" },
        },
      },
      roster,
    );

    expect(events[0]).toMatchObject({
      kind: "telegram_handoff",
      metadata: expect.objectContaining({
        handoffFromRosterKey: "pb0-openclaw-local",
        handoffToRosterKey: "pb1-hermes-local",
      }),
    });
  });

  it("keeps other roster bot mentions as plain telegram_message events", () => {
    const events = officeEventsFromTelegramWebhook(
      {
        update_id: 45,
        message: {
          message_id: 1004,
          date: 1748582403,
          text: "Please ask @Hermes2bitbot to inspect lane 2",
          from: { id: 91, username: "mike" },
          chat: { id: -100123, type: "group", title: "AI Swarm" },
        },
      },
      roster,
    );

    expect(events[0]).toMatchObject({
      id: "telegram-webhook:pb1-hermes-local:msg:45",
      kind: "telegram_message",
      metadata: expect.objectContaining({
        mentionedTelegramBots: ["@hermes2bitbot"],
        addressedToCurrentRoster: false,
      }),
    });
  });

  it("treats caption-only private edited messages as direct messages", () => {
    const events = officeEventsFromTelegramWebhook(
      {
        update_id: 46,
        edited_message: {
          message_id: 1005,
          date: 1748582404,
          caption: "Tony investigate the bridge",
          chat: { id: 1378707550, type: "private", first_name: "Mike" },
        },
      },
      roster,
    );

    expect(events[0]).toMatchObject({
      id: "telegram-webhook:pb1-hermes-local:msg:46",
      kind: "telegram_direct_message",
      chatLabel: "Mike",
      message: "Edited · Tony investigate the bridge",
      metadata: expect.objectContaining({ webhookKind: "edited_message" }),
    });
  });

  it("classifies replies to the current roster bot as telegram_mention events", () => {
    const events = officeEventsFromTelegramWebhook(
      {
        update_id: 46_1,
        message: {
          message_id: 1005,
          date: 1748582404,
          text: "Can you pick this up next?",
          from: { id: 96, username: "mike" },
          chat: { id: -100123, type: "group", title: "AI Swarm" },
          reply_to_message: {
            message_id: 999,
            from: { id: 2001, username: "Backupmik3bot", is_bot: true, first_name: "Backup" },
            text: "Previous status",
          },
        },
      },
      roster,
    );

    expect(events[0]).toMatchObject({
      kind: "telegram_mention",
      message: "Inbox · Can you pick this up next?",
      metadata: expect.objectContaining({
        addressedToCurrentRoster: true,
        repliedToCurrentRoster: true,
        replyToRosterKey: "pb1-hermes-local",
        replyToMessageId: 999,
        replyToUsername: "Backupmik3bot",
        replyToLabel: "@backupmik3bot",
      }),
    });
  });

  it("classifies group slash commands targeted at the current roster bot as telegram_command", () => {
    const events = officeEventsFromTelegramWebhook(
      {
        update_id: 46_2,
        message: {
          message_id: 1005,
          date: 1748582404,
          text: "/status@Backupmik3bot queue",
          from: { id: 96, username: "mike" },
          chat: { id: -100123, type: "group", title: "AI Swarm" },
        },
      },
      roster,
    );

    expect(events[0]).toMatchObject({
      kind: "telegram_command",
      metadata: expect.objectContaining({
        addressedToCurrentRoster: true,
        isDirectMessage: false,
        commandAddressedToCurrentRoster: true,
      }),
    });
  });

  it("builds richer previews and metadata for media-bearing updates", () => {
    const events = officeEventsFromTelegramWebhook(
      {
        update_id: 46_3,
        message: {
          message_id: 1005,
          date: 1748582404,
          caption: "latest desk layout",
          from: { id: 96, username: "mike" },
          chat: { id: -100123, type: "group", title: "AI Swarm" },
          photo: [{}, {}],
          via_bot: { id: 77, username: "relaybot" },
        },
      },
      roster,
    );

    expect(events[0]).toMatchObject({
      kind: "telegram_message",
      message: "Inbox · Photo · latest desk layout",
      metadata: expect.objectContaining({
        mediaKinds: ["photo"],
        viaBotUsername: "@relaybot",
      }),
    });
  });

  it("maps callback queries into callback + waiting events", () => {
    const events = officeEventsFromTelegramWebhook(
      {
        update_id: 47,
        callback_query: {
          id: "cb-1",
          data: "ack:incident",
          from: { id: 92, username: "mike" },
          message: {
            message_id: 1006,
            date: 1748582405,
            text: "Pick a lane",
            chat: { id: -100123, type: "group", title: "AI Swarm" },
          },
        },
      },
      roster,
    );

    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({
      id: "telegram-webhook:pb1-hermes-local:callback:47",
      kind: "telegram_callback",
      message: "Button · ack:incident",
      metadata: expect.objectContaining({
        callbackQueryId: "cb-1",
        callbackData: "ack:incident",
        webhookKind: "callback_query",
      }),
    });
    expect(events[1]).toMatchObject({
      id: "telegram-webhook:pb1-hermes-local:wait:47",
      kind: "agent_waiting",
      message: "Thinking · Button · ack:incident",
    });
  });

  it("classifies private slash commands as telegram_command", () => {
    const events = officeEventsFromTelegramWebhook(
      {
        update_id: 48,
        message: {
          message_id: 1007,
          date: 1748582406,
          text: "/status lane 1",
          from: { id: 93, username: "mike" },
          chat: { id: 1378707550, type: "private", first_name: "Mike" },
        },
      },
      roster,
    );

    expect(events[0]).toMatchObject({
      id: "telegram-webhook:pb1-hermes-local:msg:48",
      kind: "telegram_command",
      chatLabel: "Mike",
      metadata: expect.objectContaining({
        addressedToCurrentRoster: true,
        isDirectMessage: true,
      }),
    });
  });

  it("ignores empty-content updates", () => {
    expect(
      officeEventsFromTelegramWebhook(
        { update_id: 49, message: { message_id: 3, date: 1748582407, text: "   " } },
        roster,
      ),
    ).toEqual([]);
  });

  it("throws for malformed bodies or missing update ids on message events", () => {
    expect(() => officeEventsFromTelegramWebhook([], roster)).toThrowError(
      TelegramWebhookValidationError,
    );
    expect(() =>
      officeEventsFromTelegramWebhook(
        { message: { message_id: 4, date: 1748582406, text: "hello" } },
        roster,
      ),
    ).toThrowError("Telegram webhook update_id is required for message events.");
  });
});
