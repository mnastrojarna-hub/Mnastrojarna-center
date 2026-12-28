import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { getAiConfig } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { ASSISTANT_TOOLS, SQL_TOOL, runAssistantTool } from "./tools";
import { ANSWER_RULES, businessGlossary, formatSchema } from "./knowledge";

/**
 * Firemní AI asistent (majitel 26. 11.): drží linku konverzace (předchozí dotazy a odpovědi jdou s každým
 * dotazem) a data si sám dohledá a přečte nástroji (zakázky, pošta, dokumenty, faktury…) — vždy jen to,
 * co smí vidět přihlášený uživatel. Jen čte.
 */
const MAX_ROUNDS = 16;
/** Popis dat se mění jen s migrací — drží se v paměti procesu. */
const SCHEMA_TTL_MS = 30 * 60_000;
let schemaCache: { at: number; text: string } | null = null;

/** Popis všech tabulek a pohledů (jen super admin — funkce assistant_schema ostatním nic nevydá). */
async function dataSchema(): Promise<string | null> {
  if (schemaCache && Date.now() - schemaCache.at < SCHEMA_TTL_MS) return schemaCache.text;
  try {
    const db = await createClient();
    const rpc = db.rpc as unknown as (fn: string) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
    const { data, error } = await rpc.call(db, "assistant_schema");
    if (error || !Array.isArray(data) || !data.length) return null;
    schemaCache = { at: Date.now(), text: formatSchema(data) };
    return schemaCache.text;
  } catch {
    return null;
  }
}

const TOOLS_NOTE = [
  "## Nástroje",
  "Data si vždy dohledej nástroji: zakázky a jejich detail, pošta (e-maily, vlákna, přílohy), dokumenty zakázky, nabídky, faktury vydané i přijaté, zákazníci, dodavatelé, výkresy, provize.",
  "Hledej postupně: najdi zakázku / e-mail, pak otevři detail nebo dokument. Když nic nenajdeš, zkus jiná slova (číslo bez předpony, část názvu firmy, číslo výkresu) a teprve pak řekni, že to v systému není.",
  "U faktur vydaných ber součty z řádku „Součty za celé období“ — jsou úplné.",
].join("\n");

export interface AssistantTurn { role: "user" | "assistant"; content: string }

/**
 * `fullData` = přihlášený je super admin (majitel): dostane dotazy nad celou databází (dotaz_sql), firemní slovník
 * a popis dat. Ostatní mají nástroje nad daty, která smí vidět v aplikaci.
 */
export async function runAssistant(input: { history: AssistantTurn[]; question: string; today: string; fullData?: boolean; userName?: string | null }): Promise<{ answer: string; tools: string[] }> {
  const { apiKey, model } = await getAiConfig();
  if (!apiKey) {
    return { answer: "AI asistent zatím není aktivní — doplň Claude API klíč v Nastavení → Integrace.", tools: [] };
  }
  const client = new Anthropic({ apiKey });
  const messages: Anthropic.MessageParam[] = [
    ...input.history.slice(-30).map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: `(Dnes je ${input.today}.)\n\n${input.question}` },
  ];
  const schema = input.fullData ? await dataSchema() : null;
  const full = Boolean(schema);
  const who = input.userName ? `Ptá se ${input.userName}${full ? " — majitel / super admin, smí vidět všechna data firmy bez omezení" : ""}.` : "";
  const system: Anthropic.TextBlockParam[] = [
    { type: "text", text: [ANSWER_RULES, TOOLS_NOTE, full ? businessGlossary() : "", who].filter(Boolean).join("\n\n") },
    ...(schema ? [{ type: "text" as const, text: schema }] : []),
  ];
  system[system.length - 1].cache_control = { type: "ephemeral" };
  const tools = full ? [SQL_TOOL, ...ASSISTANT_TOOLS] : ASSISTANT_TOOLS;
  const used: string[] = [];
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const res = await client.messages.create({
      model,
      max_tokens: 16000,
      thinking: { type: "adaptive" },
      output_config: { effort: "high" },
      system,
      tools,
      messages,
    });
    if (res.stop_reason === "refusal") return { answer: "Na tohle ti neodpovím.", tools: used };
    const calls = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    if (res.stop_reason !== "tool_use" || !calls.length) {
      const text = res.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("\n").trim();
      return { answer: text || "Odpověď se nepodařilo sestavit — zkus dotaz položit jinak.", tools: used };
    }
    // celé content (i thinking bloky) zpět beze změny
    messages.push({ role: "assistant", content: res.content });
    const results = await Promise.all(calls.map(async (c): Promise<Anthropic.ToolResultBlockParam> => {
      used.push(c.name);
      try {
        const out = await runAssistantTool(c.name, (c.input ?? {}) as Record<string, unknown>);
        return { type: "tool_result", tool_use_id: c.id, content: out };
      } catch (err) {
        return { type: "tool_result", tool_use_id: c.id, is_error: true, content: err instanceof Error ? err.message : "Nástroj selhal." };
      }
    }));
    messages.push({ role: "user", content: results });
  }
  return { answer: "Dotaz je příliš rozsáhlý — zkus ho rozdělit na menší otázky.", tools: used };
}
