import type { OfficeEventInput, OfficeEventKind } from "@/lib/officeEvents";
import {
  DEFAULT_TELEGRAM_ROSTER,
  findTelegramRosterEntries,
  findTelegramRosterEntry,
  type TelegramRosterEntry,
} from "@/lib/telegramRoster";

interface TelegramUserLike {
  id?: number;
  username?: string;
  first_name?: string;
  last_name?: string;
  is_bot?: boolean;
}

interface TelegramChatLike {
  id?: number;
  type?: string;
  title?: string;
  username?: string;
  first_name?: string;
  last_name?: string;
}

interface TelegramMessageEntityLike {
  type?: string;
  offset?: number;
  length?: number;
  user?: TelegramUserLike;
}

interface TelegramCallbackQueryLike {
  id?: string;
  data?: string;
  from?: TelegramUserLike;
  message?: TelegramMessageLike;
}

export interface TelegramMessageLike {
  message_id?: number;
  date?: number;
  text?: string;
  caption?: string;
  entities?: TelegramMessageEntityLike[];
  caption_entities?: TelegramMessageEntityLike[];
  from?: TelegramUserLike;
  chat?: TelegramChatLike;
  reply_to_message?: TelegramMessageLike;
  via_bot?: TelegramUserLike;
  photo?: Array<Record<string, unknown>>;
  video?: Record<string, unknown>;
  animation?: Record<string, unknown>;
  document?: { file_name?: string; mime_type?: string };
  audio?: { title?: string; performer?: string; file_name?: string };
  voice?: Record<string, unknown>;
  sticker?: { emoji?: string; set_name?: string };
  poll?: { question?: string };
  location?: { latitude?: number; longitude?: number };
  venue?: { title?: string; address?: string };
  contact?: { first_name?: string; last_name?: string; phone_number?: string };
}

export interface TelegramWebhookUpdateLike {
  update_id?: number;
  message?: TelegramMessageLike;
  edited_message?: TelegramMessageLike;
  callback_query?: TelegramCallbackQueryLike;
}

export class TelegramWebhookValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TelegramWebhookValidationError";
  }
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeChatLabel(chat?: TelegramChatLike) {
  if (!chat) return "Telegram";
  const personLabel = [chat.first_name, chat.last_name].filter(Boolean).join(" ");
  return (chat.title ?? chat.username ?? personLabel) || "Telegram";
}

function messagePreview(message: TelegramMessageLike) {
  const raw = (message.text ?? message.caption ?? "").trim().replace(/\s+/g, " ");
  const mediaPrefix = telegramMediaPrefix(message);

  if (raw && mediaPrefix) return `${mediaPrefix} · ${raw}`.slice(0, 120);
  if (raw) return raw.slice(0, 120);
  if (mediaPrefix) return telegramMediaFallback(message).slice(0, 120);
  return "";
}

function callbackPreview(callback: TelegramCallbackQueryLike) {
  const data = callback.data?.trim().replace(/\s+/g, " ");
  if (data) return `Button · ${data.slice(0, 100)}`;
  const origin = callback.message ? messagePreview(callback.message) : "";
  return origin ? `Button · ${origin}` : "Button tap";
}

function eventTimestamp(message: TelegramMessageLike) {
  if (typeof message.date === "number" && Number.isFinite(message.date)) {
    return new Date(message.date * 1000).toISOString();
  }
  return new Date().toISOString();
}

function normalizeTelegramIdentity(value?: string) {
  return value?.trim().replace(/^@/, "").toLowerCase() ?? "";
}

function displayName(user?: TelegramUserLike) {
  if (!user) return undefined;
  const full = [user.first_name, user.last_name].filter(Boolean).join(" ").trim();
  return user.username ? `@${normalizeTelegramIdentity(user.username)}` : full || undefined;
}

function telegramMediaPrefix(message: TelegramMessageLike) {
  if (Array.isArray(message.photo) && message.photo.length) return "Photo";
  if (message.video) return "Video";
  if (message.animation) return "GIF";
  if (message.document) return "Document";
  if (message.audio) return "Audio";
  if (message.voice) return "Voice";
  if (message.sticker) return "Sticker";
  if (message.poll) return "Poll";
  if (message.venue) return "Venue";
  if (message.location) return "Location";
  if (message.contact) return "Contact";
  return "";
}

function telegramMediaKinds(message: TelegramMessageLike) {
  return [
    Array.isArray(message.photo) && message.photo.length ? "photo" : null,
    message.video ? "video" : null,
    message.animation ? "animation" : null,
    message.document ? "document" : null,
    message.audio ? "audio" : null,
    message.voice ? "voice" : null,
    message.sticker ? "sticker" : null,
    message.poll ? "poll" : null,
    message.venue ? "venue" : null,
    message.location ? "location" : null,
    message.contact ? "contact" : null,
  ].filter(Boolean) as string[];
}

function telegramMediaFallback(message: TelegramMessageLike) {
  if (message.poll?.question?.trim()) return `Poll · ${message.poll.question.trim()}`;
  if (message.document?.file_name?.trim()) return `Document · ${message.document.file_name.trim()}`;
  if (message.audio?.title?.trim()) {
    const performer = message.audio.performer?.trim();
    return performer
      ? `Audio · ${performer} — ${message.audio.title.trim()}`
      : `Audio · ${message.audio.title.trim()}`;
  }
  if (message.audio?.file_name?.trim()) return `Audio · ${message.audio.file_name.trim()}`;
  if (message.sticker?.emoji?.trim()) return `Sticker · ${message.sticker.emoji.trim()}`;
  if (message.venue?.title?.trim()) return `Venue · ${message.venue.title.trim()}`;
  if (message.contact) {
    const contactName = [message.contact.first_name, message.contact.last_name]
      .filter(Boolean)
      .join(" ")
      .trim();
    return contactName ? `Contact · ${contactName}` : "Contact";
  }
  return telegramMediaPrefix(message) || "Telegram update";
}

const ROSTER_BOT_USERNAMES = new Set(
  DEFAULT_TELEGRAM_ROSTER.map((entry) => normalizeTelegramIdentity(entry.telegramBot)).filter(
    Boolean,
  ),
);

function explicitMentionUsernames(message: TelegramMessageLike) {
  const content = message.text ?? message.caption ?? "";
  const entities = message.entities ?? message.caption_entities ?? [];
  const mentions = new Set<string>();

  for (const entity of entities) {
    if (entity.type === "mention") {
      const offset = entity.offset;
      const length = entity.length;
      if (typeof offset !== "number" || offset < 0 || typeof length !== "number" || length <= 1) {
        continue;
      }

      const slice = content.slice(offset, offset + length);
      const normalized = normalizeTelegramIdentity(slice);
      if (normalized) mentions.add(normalized);
      continue;
    }

    if (entity.type === "text_mention") {
      const normalized = normalizeTelegramIdentity(entity.user?.username);
      if (normalized) mentions.add(normalized);
    }
  }

  for (const match of content.matchAll(/@([a-zA-Z0-9_]{5,})\b/g)) {
    const normalized = normalizeTelegramIdentity(match[1]);
    if (normalized) mentions.add(normalized);
  }

  return [...mentions];
}

function handoffForRoster(preview: string, rosterBot?: string) {
  const username = normalizeTelegramIdentity(rosterBot);
  if (!username) return false;

  const normalizedPreview = preview.toLowerCase();
  const mention = `@${username}`;

  return [
    `handoff to ${mention}`,
    `hand off to ${mention}`,
    `pass to ${mention}`,
    `route to ${mention}`,
    `send to ${mention}`,
    `${mention} take`,
    `${mention}: take`,
    `${mention}, take`,
    `${mention} handle`,
    `${mention}: handle`,
    `${mention}, handle`,
    `${mention} own`,
    `${mention} grab`,
    `${mention} pick up`,
  ].some((needle) => normalizedPreview.includes(needle));
}

function rosterKeysForMentionUsernames(usernames: string[]) {
  return [
    ...new Set(
      usernames
        .flatMap((username) => findTelegramRosterEntries(username).map((entry) => entry.key))
        .filter(Boolean),
    ),
  ];
}

function senderRosterKey(message: TelegramMessageLike) {
  return findTelegramRosterEntry(message.from?.username)?.key;
}

function replyTargetsCurrentRoster(message: TelegramMessageLike, roster: TelegramRosterEntry) {
  const replyFrom = message.reply_to_message?.from;
  if (!replyFrom) return false;
  return findTelegramRosterEntries(replyFrom.username).some((entry) => entry.key === roster.key);
}

function commandForRoster(preview: string, rosterBot?: string) {
  const username = normalizeTelegramIdentity(rosterBot);
  if (!username) return false;
  return new RegExp(`^/[a-z0-9_]+@${username}(?:\\s|$)`, "i").test(preview);
}

function escapeForRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function addressByRosterAlias(preview: string, roster: TelegramRosterEntry) {
  const aliases = [roster.label, roster.profile, roster.telegramBot, ...(roster.aliases ?? [])]
    .map((value) => normalizeTelegramIdentity(value))
    .filter((value) => value && value !== "default");

  const lowered = preview.trim().toLowerCase();
  return aliases.some((alias) =>
    new RegExp(
      `^(?:(?:hey|hi|yo|ok|okay)\\s+)?@?${escapeForRegex(alias)}(?:[,:-]|\\s)+(?:please|can|could|would|will|need|take|handle|check|review|inspect|investigate|help|look|triage|own|grab|pick)\\b`,
      "i",
    ).test(lowered),
  );
}

function eventKindForMessage(
  message: TelegramMessageLike,
  preview: string,
  roster: TelegramRosterEntry,
): { kind: OfficeEventKind; metadata?: Record<string, unknown> } {
  const mentionedRosterBots = explicitMentionUsernames(message).filter((username) =>
    ROSTER_BOT_USERNAMES.has(username),
  );
  const mentionedRosterKeys = rosterKeysForMentionUsernames(mentionedRosterBots);
  const targetsCurrentRoster = mentionedRosterBots.includes(
    normalizeTelegramIdentity(roster.telegramBot),
  );
  const chatType = message.chat?.type;
  const isDirectMessage = chatType === "private";
  const repliedToCurrentRoster = replyTargetsCurrentRoster(message, roster);
  const aliasAddressedCurrentRoster = addressByRosterAlias(preview, roster);
  const commandAddressedCurrentRoster = commandForRoster(preview, roster.telegramBot);
  const addressedToCurrentRoster =
    isDirectMessage ||
    targetsCurrentRoster ||
    repliedToCurrentRoster ||
    aliasAddressedCurrentRoster ||
    commandAddressedCurrentRoster;
  const replyRosterKey = findTelegramRosterEntry(message.reply_to_message?.from?.username)?.key;

  if ((isDirectMessage && preview.startsWith("/")) || commandAddressedCurrentRoster) {
    return {
      kind: "telegram_command",
      metadata: {
        addressedToCurrentRoster: true,
        isDirectMessage,
        commandAddressedToCurrentRoster: commandAddressedCurrentRoster,
      },
    };
  }

  if (isDirectMessage) {
    return {
      kind: "telegram_direct_message",
      metadata: {
        addressedToCurrentRoster: true,
        isDirectMessage: true,
      },
    };
  }

  if (addressedToCurrentRoster && handoffForRoster(preview, roster.telegramBot)) {
    return {
      kind: "telegram_handoff",
      metadata: {
        mentionedTelegramBots: mentionedRosterBots.map((username) => `@${username}`),
        mentionedRosterKeys,
        addressedToCurrentRoster: true,
        addressedByAlias: aliasAddressedCurrentRoster,
        repliedToCurrentRoster,
        replyToRosterKey: replyRosterKey,
        handoffToRosterKey: roster.key,
        handoffFromRosterKey:
          mentionedRosterKeys.find((key) => key !== roster.key) ??
          (() => {
            const senderKey = senderRosterKey(message);
            return senderKey && senderKey !== roster.key ? senderKey : undefined;
          })(),
      },
    };
  }

  if (addressedToCurrentRoster) {
    return {
      kind: "telegram_mention",
      metadata: {
        mentionedTelegramBots: mentionedRosterBots.map((username) => `@${username}`),
        mentionedRosterKeys,
        addressedToCurrentRoster: true,
        addressedByAlias: aliasAddressedCurrentRoster,
        repliedToCurrentRoster,
        replyToRosterKey: replyRosterKey,
      },
    };
  }

  return {
    kind: "telegram_message",
    metadata: mentionedRosterBots.length
      ? {
          mentionedTelegramBots: mentionedRosterBots.map((username) => `@${username}`),
          mentionedRosterKeys,
          addressedToCurrentRoster: false,
        }
      : undefined,
  };
}

function parseWebhookUpdate(raw: unknown): TelegramWebhookUpdateLike {
  if (!isObjectRecord(raw)) {
    throw new TelegramWebhookValidationError("Telegram webhook body must be a JSON object.");
  }

  const updateId = raw.update_id;
  if (updateId !== undefined && (typeof updateId !== "number" || !Number.isFinite(updateId))) {
    throw new TelegramWebhookValidationError(
      "Telegram webhook update_id must be numeric when present.",
    );
  }

  return raw as TelegramWebhookUpdateLike;
}

export function officeEventsFromTelegramWebhook(
  raw: unknown,
  roster: TelegramRosterEntry,
): OfficeEventInput[] {
  const update = parseWebhookUpdate(raw);
  if (typeof update.update_id !== "number" || !Number.isFinite(update.update_id)) {
    throw new TelegramWebhookValidationError(
      "Telegram webhook update_id is required for message events.",
    );
  }

  if (update.callback_query) {
    const callback = update.callback_query;
    const source = `telegram-webhook:${roster.key}`;
    const ts = eventTimestamp(callback.message ?? {});
    const preview = callbackPreview(callback);
    const chatLabel = normalizeChatLabel(callback.message?.chat);
    const metadata = {
      direction: "inbound",
      updateId: update.update_id,
      callbackQueryId: callback.id,
      callbackData: callback.data,
      messageId: callback.message?.message_id,
      chatId: callback.message?.chat?.id,
      chatType: callback.message?.chat?.type,
      fromId: callback.from?.id,
      fromUsername: callback.from?.username,
      rawDate: callback.message?.date,
      webhookKind: "callback_query",
      addressedToCurrentRoster: true,
    } satisfies Record<string, unknown>;

    const identity = {
      rosterKey: roster.key,
      actorLabel: roster.label,
      telegramBot: roster.telegramBot,
      profile: roster.profile,
      lane: roster.lane,
      chatLabel,
    } satisfies Partial<OfficeEventInput>;

    return [
      {
        id: `${source}:callback:${update.update_id}`,
        ts,
        source,
        kind: "telegram_callback",
        status: "active",
        ...identity,
        message: preview,
        metadata,
      },
      {
        id: `${source}:wait:${update.update_id}`,
        ts,
        source,
        kind: "agent_waiting",
        status: "waiting",
        ...identity,
        message: `Thinking · ${preview}`,
        metadata: {
          ...metadata,
          derivedFrom: `${source}:callback:${update.update_id}`,
        },
      },
    ];
  }

  const message = update.message ?? update.edited_message;
  if (!message) return [];

  const preview = messagePreview(message);
  if (!preview) return [];

  const ts = eventTimestamp(message);
  const source = `telegram-webhook:${roster.key}`;
  const chatLabel = normalizeChatLabel(message.chat);
  const classification = eventKindForMessage(message, preview, roster);
  const metadata = {
    direction: "inbound",
    updateId: update.update_id,
    messageId: message.message_id,
    chatId: message.chat?.id,
    chatType: message.chat?.type,
    fromId: message.from?.id,
    fromUsername: message.from?.username,
    fromLabel: displayName(message.from),
    fromIsBot: message.from?.is_bot,
    rawDate: message.date,
    mediaKinds: telegramMediaKinds(message),
    viaBotUsername: message.via_bot?.username
      ? `@${normalizeTelegramIdentity(message.via_bot.username)}`
      : undefined,
    replyToMessageId: message.reply_to_message?.message_id,
    replyToUsername: message.reply_to_message?.from?.username,
    replyToLabel: displayName(message.reply_to_message?.from),
    webhookKind: update.message ? "message" : "edited_message",
    ...classification.metadata,
  } satisfies Record<string, unknown>;

  const identity = {
    rosterKey: roster.key,
    actorLabel: roster.label,
    telegramBot: roster.telegramBot,
    profile: roster.profile,
    lane: roster.lane,
    chatLabel,
  } satisfies Partial<OfficeEventInput>;

  return [
    {
      id: `${source}:msg:${update.update_id}`,
      ts,
      source,
      kind: classification.kind,
      status: "active",
      ...identity,
      message: `${update.edited_message ? "Edited" : "Inbox"} · ${preview}`,
      metadata,
    },
    {
      id: `${source}:wait:${update.update_id}`,
      ts,
      source,
      kind: "agent_waiting",
      status: "waiting",
      ...identity,
      message: `Thinking · ${preview}`,
      metadata: {
        ...metadata,
        derivedFrom: `${source}:msg:${update.update_id}`,
      },
    },
  ];
}
