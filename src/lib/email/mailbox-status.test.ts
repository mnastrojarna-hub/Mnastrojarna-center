import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { AUTH_RETRY_AFTER_MS, credentialFingerprint, isAuthBlocked } from "./mailbox-status";

describe("automatika po odmítnutém hesle (2. 12.)", () => {
  const box = { provider: "imap" as const, email: "a@firma.test", config: { imap_host: "mail.firma.test", imap_user: "a@firma.test", imap_password: "x" } as never };
  it("blokuje se stejnými údaji, ale po 3 h bez pokusu to zkusí znovu", () => {
    const fp = credentialFingerprint(box.provider, box.email, box.config);
    const now = Date.parse("2026-12-02T10:00:00Z");
    const recent = { last_sync_error_kind: "auth", last_sync_auth_fp: fp, last_sync_attempt_at: new Date(now - 10 * 60_000).toISOString() };
    expect(isAuthBlocked(recent, box, now)).toBe(true);
    const old = { ...recent, last_sync_attempt_at: new Date(now - AUTH_RETRY_AFTER_MS - 1000).toISOString() };
    expect(isAuthBlocked(old, box, now)).toBe(false);
  });
});
