import { describe, expect, it } from "vitest";
import {
  assessWebhookBaseUrl,
  buildWebhookRegistrationPlan,
  resolveRosterSelection,
  tokenEnvCandidatesForRoster,
  webhookUrlForRoster,
} from "@/lib/telegramWebhookRegistration";

describe("telegramWebhookRegistration", () => {
  it("builds deterministic token env candidates from roster identities", () => {
    expect(tokenEnvCandidatesForRoster(resolveRosterSelection(["pb1-hermes-local"])[0])).toEqual(
      expect.arrayContaining([
        "TELEGRAM_BOT_TOKEN_PB1_HERMES_LOCAL",
        "TELEGRAM_BOT_TOKEN_PB1",
        "TELEGRAM_BOT_TOKEN_BACKUPMIK3BOT",
        "BOT_TOKEN_BACKUP",
      ]),
    );
  });

  it("builds a registration plan and skips rosters without tokens", () => {
    const plan = buildWebhookRegistrationPlan(
      {
        baseUrl: "https://office.example.com/",
        onlyRosterKeys: ["pb1-hermes-local", "pb2-hermes-local"],
        secretToken: "secret-1",
      },
      {
        TELEGRAM_BOT_TOKEN_PB1_HERMES_LOCAL: "token-1",
      },
    );

    expect(plan.baseUrl).toBe("https://office.example.com");
    expect(plan.entries).toHaveLength(1);
    expect(plan.entries[0]).toMatchObject({
      webhookUrl: "https://office.example.com/api/telegram-webhook/pb1-hermes-local",
      tokenEnvName: "TELEGRAM_BOT_TOKEN_PB1_HERMES_LOCAL",
      token: "token-1",
      secretToken: "secret-1",
      roster: expect.objectContaining({ key: "pb1-hermes-local" }),
    });
    expect(plan.skipped).toHaveLength(1);
    expect(plan.skipped[0]).toMatchObject({
      roster: expect.objectContaining({ key: "pb2-hermes-local" }),
      reason: "No token env found for roster.",
    });
  });

  it("honors explicit token env mappings", () => {
    const plan = buildWebhookRegistrationPlan(
      {
        baseUrl: "https://office.example.com",
        onlyRosterKeys: ["pb3-hermes-local"],
        tokenEnvByRosterKey: {
          "pb3-hermes-local": "CUSTOM_PB3_TOKEN",
        },
      },
      {
        CUSTOM_PB3_TOKEN: "token-3",
        TELEGRAM_BOT_TOKEN_PB3_HERMES_LOCAL: "ignored",
      },
    );

    expect(plan.entries).toHaveLength(1);
    expect(plan.entries[0].tokenEnvName).toBe("CUSTOM_PB3_TOKEN");
    expect(plan.entries[0].token).toBe("token-3");
  });

  it("rejects unknown roster selection", () => {
    expect(() => resolveRosterSelection(["not-real"])).toThrowError(
      "Unknown roster keys: not-real",
    );
  });

  it("builds webhook URLs without duplicate slashes", () => {
    expect(webhookUrlForRoster("https://office.example.com///", "pb1-hermes-local")).toBe(
      "https://office.example.com/api/telegram-webhook/pb1-hermes-local",
    );
  });

  it("normalizes and validates public webhook base URLs", () => {
    expect(assessWebhookBaseUrl("https://office.example.com///")).toMatchObject({
      baseUrl: "https://office.example.com",
      warnings: [],
      errors: [],
      hostname: "office.example.com",
      protocol: "https:",
    });

    expect(assessWebhookBaseUrl("https://127.0.0.1:3000")).toMatchObject({
      baseUrl: "https://127.0.0.1:3000",
      warnings: [
        "Base URL hostname looks local/private; Telegram will not reach localhost/LAN-only origins.",
      ],
      errors: [],
    });

    expect(assessWebhookBaseUrl("http://office.example.com").errors).toContain(
      "Telegram webhooks require an https:// public base URL.",
    );
    expect(assessWebhookBaseUrl("https://office.example.com/foo").errors).toContain(
      "Base URL must be an origin only (scheme + host [+ port]) with no path, query, or hash.",
    );
  });
});
