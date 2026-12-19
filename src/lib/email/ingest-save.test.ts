import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * Uložení stažené pošty do databáze (databáze nahrazená atrapou):
 * - zprávu, kterou databáze odmítne, NEsmí stahování tiše zahodit a označit jako staženou (8. 12.),
 * - první zpráva běhu se uloží i po uplynutí času (jinak se stahování nepohnulo nikdy),
 * - text pro databázi bez znaku NUL a bez půlky emoji.
 */

type Call = { table: string; op: string; payload?: Record<string, unknown> };
const calls: Call[] = [];
let onEmailUpsert: (payload: Record<string, unknown>, n: number) => { data: unknown; error: { message: string } | null };

function fakeDb() {
  const from = (table: string) => {
    const call: Call = { table, op: "select" };
    const b: unknown = new Proxy(function () {}, {
      get(_t, prop: string) {
        if (prop === "then") {
          return (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => {
            let out: { data: unknown; error: { message: string } | null } = { data: null, error: null };
            if (call.table === "emails" && call.op === "upsert") {
              const n = calls.filter((c) => c.table === "emails" && c.op === "upsert").length;
              calls.push(call);
              out = onEmailUpsert(call.payload ?? {}, n);
            } else calls.push(call);
            return Promise.resolve(out).then(res, rej);
          };
        }
        return (...args: unknown[]) => {
          if (["upsert", "insert", "update", "delete"].includes(prop)) {
            call.op = prop;
            call.payload = args[0] as Record<string, unknown>;
          }
          return b;
        };
      },
    });
    return b;
  };
  return { from, rpc: async () => ({ data: null, error: null }), storage: { from: () => ({ upload: async () => ({ error: null }) }) } };
}

vi.mock("@/lib/settings", () => ({
  getAiConfig: async () => ({ apiKey: undefined, model: "claude-test" }),
  getSetting: async () => undefined,
  getImapConfig: async () => ({ port: 993 }),
  getGraphConfig: async () => ({}),
}));
vi.mock("@/lib/supabase/server", async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  isSupabaseConfigured: () => true,
  hasServiceKey: () => true,
  createAdminClient: () => fakeDb(),
}));

const mail = (i: number, extra: Record<string, unknown> = {}) => ({
  messageId: `t${i}@test`, fromName: "Zákazník", fromEmail: "z@zakaznik.cz", subject: `Zpráva ${i}`, body: `Text ${i}`,
  receivedAt: new Date().toISOString(), ...extra,
});
const upserts = () => calls.filter((c) => c.table === "emails" && c.op === "upsert");

beforeEach(() => {
  calls.length = 0;
  onEmailUpsert = (_p, n) => ({ data: { id: `id-${n}` }, error: null });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("uložení stažené pošty", () => {
  it("text pro databázi: bez NUL a bez osamocené půlky emoji (PostgreSQL by e-mail odmítl)", async () => {
    const { dbText, ingestEmailsProgress } = await import("./ingest");
    expect(dbText("a\u0000b")).toBe("ab");
    expect(dbText("ok 😀".slice(0, 4))).toBe("ok �");
    expect(dbText("\uDE00x")).toBe("�x");
    expect(dbText("Příliš žluťoučký 😀 kůň")).toBe("Příliš žluťoučký 😀 kůň");
    expect(dbText(undefined)).toBeNull();
    // tělo zkrácené uprostřed emoji + NUL (text/plain v UTF-16) → do databáze jde čistý text
    const r = await ingestEmailsProgress([mail(1, { subject: "N\u0000UL", body: `${"x".repeat(199)}😀` })], "box");
    expect(r).toEqual({ processed: 1, ingested: 1 });
    const row = upserts()[0].payload!;
    expect(row.subject).toBe("NUL");
    expect(JSON.stringify(row)).not.toMatch(/\\u0000|\\ud83d(?!\\ude00)/i);
    expect(String(row.snippet).endsWith("�")).toBe(true);
  });

  it("zprávu, kterou databáze odmítne, uloží aspoň zkráceně s hláškou — neztratí se a další se uloží normálně", async () => {
    const { ingestEmailsProgress } = await import("./ingest");
    onEmailUpsert = (p, n) => (String(p.body_text).includes("ZLÁ") ? { data: null, error: { message: "invalid input" } } : { data: { id: `id-${n}` }, error: null });
    const r = await ingestEmailsProgress([mail(1), mail(2, { body: "ZLÁ zpráva", subject: "Poptávka\u0001 dílu" }), mail(3)], "box");
    expect(r).toEqual({ processed: 3, ingested: 3 });
    const rows = upserts().map((c) => c.payload!);
    expect(rows).toHaveLength(4); // 2. zpráva dvakrát: celá (odmítnutá) + zkrácená
    expect(rows[2]).toMatchObject({ message_id: "t2@test", from_email: "z@zakaznik.cz", subject: "Poptávka  dílu" });
    expect(rows[2].body_text).toMatch(/^⚠ Obsah této zprávy se nepodařilo uložit — otevři ji ve webmailu/);
    expect(rows[3]).toMatchObject({ message_id: "t3@test", body_text: "Text 3" });
  });

  it("výpadek databáze: zastaví se PŘED neuloženou zprávou (stav se neposune, zkusí se znovu) a vrátí chybu", async () => {
    const { ingestEmailsProgress, ingestInChunks } = await import("./ingest");
    onEmailUpsert = (p, n) => (p.message_id === "t1@test" ? { data: { id: `id-${n}` }, error: null } : { data: null, error: { message: "connection refused" } });
    const r = await ingestEmailsProgress([mail(1), mail(2), mail(3)], "box");
    expect(r.processed).toBe(1); // dřív 3 — zprávy 2 a 3 by se už nikdy nestáhly
    expect(r.ingested).toBe(1);
    expect(r.error).toMatch(/„Zpráva 2“ se nepodařilo uložit \(connection refused\)/);
    expect(upserts().some((c) => c.payload!.message_id === "t3@test")).toBe(false);

    calls.length = 0;
    const p = await ingestInChunks([1, 2, 3, 4, 5, 6, 7].map((i) => mail(i)), { id: "box", owner_id: null }, undefined, Date.now() + 60_000);
    expect(p).toMatchObject({ processed: 1, ingested: 1 });
    expect(p.error).toMatch(/nepodařilo uložit/);
  });

  it("po čase: první nová zpráva běhu se uloží vždy (atLeastOne), další až příště; už stažené se jen přeskočí", async () => {
    const { ingestEmailsProgress, ingestInChunks } = await import("./ingest");
    const past = Date.now() - 1;
    expect(await ingestEmailsProgress([mail(1), mail(2)], "box", { stopAt: past })).toEqual({ processed: 0, ingested: 0 });
    expect(upserts()).toHaveLength(0);
    expect(await ingestEmailsProgress([mail(1), mail(2), mail(3)], "box", { stopAt: past, atLeastOne: true })).toEqual({ processed: 1, ingested: 1 });
    expect(upserts().map((c) => c.payload!.message_id)).toEqual(["t1@test"]);

    calls.length = 0;
    const progress = await ingestInChunks([1, 2, 3, 4, 5, 6, 7].map((i) => mail(i)), { id: "box", owner_id: null }, undefined, past, undefined, undefined, undefined, true);
    expect(progress).toEqual({ processed: 1, ingested: 1 });
  });
});
