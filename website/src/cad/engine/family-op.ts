/**
 * Rodina souborů v enginu (R26-07): `rodina`, `rodina přejít …`, `rodina aktualizovat`, `rodina automatika …`. Stav a plán jsou
 * tytéž jako v pruhu aplikace (w26rodina/family.ts). Přepis: v aplikaci ho dělá pruh sám po doběhnutí příkazu (má povolení
 * k souborům a ptá se na změny odjinud), v CLI se zopakují exporty do výstupní složky – stejný název, předchozí obsah jiné
 * revize zůstane vedle jako „(stará revize …)“ (cli/out-revisions.ts). Vydaný výkres se nikdy nepřepíše.
 */
import { formatName, modelId, nextRev, reexportCmd } from "../doc-outputs";
import { tr } from "../i18n";
import { loadSettings } from "../settings";
import { cardPath, familyCards, familyMembers, updatePlan, type CardTab, type Member, type UpdatePlan } from "../w26rodina/family";
import type { FamilyCmd } from "../w26rodina/family-cmd";
import type { CadDoc } from "../types";
import { sayKv, type OpCtx } from "./ops/util";
import { runFix } from "./outputs-ops";
import { runOf } from "./run-doc";

const MARK: Record<Member["state"], string> = { current: "✓", stale: "⚠", revision: "⚠", external: "⚠", error: "✗", unknown: "?", none: "·" };
const autoOn = (): boolean => loadSettings().familyAuto !== false;

/** sestavy nad dokumentem (nejvyšší první): úprava v kontextu, jinak otevřené sestavy, které díl obsahují */
function above(ctx: OpCtx, doc: CadDoc): string[] {
  const stack = ctx.ws.asm.stack.map((x) => x.asm.name);
  if (stack.length) return stack;
  const tabs: CardTab[] = ctx.ws.listDocs().map((x, i) => ({ id: String(i), kind: x.doc.kind === "assembly" ? "assembly" : x.doc.kind === "draft" ? "draft" : "part", title: x.doc.name, docId: String(i), doc: x.doc }));
  const cards = familyCards(tabs);
  const me = cards.find((c) => c.title === doc.name && c.kind === (doc.kind === "assembly" ? "assembly" : doc.kind === "draft" ? "draft" : "part"));
  return me ? cardPath(cards, me.id).slice(0, -1).map((c) => c.title) : [];
}

const kv = (doc: CadDoc, ms: readonly Member[], p: UpdatePlan) => `${ms.map((m) => `${m.id.replace("x:", "")}=${m.id === "model" ? modelId(doc).rev : m.state}`).join(" ")} update=${p.files.length} revision=${p.blocked.length} auto=${autoOn() ? "on" : "off"}`;

function show(ctx: OpCtx): void {
  const doc = runOf(ctx).doc;
  const ms = familyMembers(doc);
  const p = updatePlan(doc);
  const L = [tr("Rodina souborů: {0}", [...above(ctx, doc), doc.name].join(" › "))];
  for (const m of ms) L.push(`  ${MARK[m.state]} ${m.label}: ${m.detail}`);
  if (p.files.length) L.push(tr("K přepsání: {0} → rodina aktualizovat", p.files.map((x) => `${formatName(x.rec.format)} „${x.rec.file}“`).join(", ")));
  for (const x of p.blocked) L.push(tr("Vydaný výkres „{0}“ se nepřepíše → výkres vydat {1}", x.rec.file, nextRev(x.rec.rev)));
  sayKv(ctx, kv(doc, ms, p), L.join("\n"));
}

async function update(ctx: OpCtx): Promise<void> {
  const r = runOf(ctx);
  const p = updatePlan(r.doc);
  const blocked = p.blocked.map((x) => tr("Vydaný výkres „{0}“ se nepřepíše → výkres vydat {1}", x.rec.file, nextRev(x.rec.rev)));
  const say = (done: number, L: string[]) => sayKv(ctx, `updated=${done} ${kv(r.doc, familyMembers(r.doc), updatePlan(r.doc))}`, [...L, ...blocked].join("\n"));
  if (!p.files.length) return say(0, [tr("Rodina: žádný soubor k přepsání")]);
  const ui = ctx.host.ui?.family;
  if (ui) {
    ui("update");
    return say(0, [tr("→ K přepsání: {0}. Aplikace soubory přepíše hned po tomto příkazu, průběh ukazuje pruh souborů.", p.files.map((x) => x.rec.file).join(", "))]);
  }
  const L: string[] = [];
  let done = 0;
  // tentýž příkaz jednou (dva záznamy téhož výstupu)
  for (const cmd of new Set(p.files.map((x) => reexportCmd(r.doc, x.rec)))) {
    const f = await runFix(ctx, cmd);
    if (f.ran && !f.problems.length) done++;
    L.push(f.ran && !f.problems.length ? `  ✓ ${cmd}` : `  ⚠ ${cmd} – ${f.problems.join(", ") || tr("nedoběhlo")}`);
  }
  say(done, [tr("Rodina: soubory znovu ({0} z {1})", done, L.length), ...L]);
}

async function go(ctx: OpCtx, cmd: Extract<FamilyCmd, { op: "go" }>): Promise<void> {
  const r = runOf(ctx);
  const run = async (text: string) => {
    const f = await runFix(ctx, text);
    if (!f.ran) throw new Error(tr("rodina přejít: „{0}“ se nepovedlo", text));
  };
  if (cmd.name !== undefined) {
    const n = cmd.name.trim().toLowerCase();
    const open = ctx.ws.listDocs().some((x) => x.doc.name.trim().toLowerCase() === n);
    if (cmd.name.includes('"')) throw new Error(tr("rodina přejít: název s uvozovkami nejde zadat"));
    await run(open ? `záložka "${cmd.name}"` : `sestava otevřít "${cmd.name}"`);
  } else if (cmd.to === "up") {
    if (ctx.ws.asm.stack.length) await run("sestava hotovo");
    else {
      const top = above(ctx, r.doc).pop();
      if (!top) throw new Error(tr("rodina přejít nahoru: díl „{0}“ není v žádné otevřené sestavě", r.doc.name));
      await run(`záložka "${top}"`);
    }
  } else if (cmd.to === "model") [r.openDrawingAfter, r.closeDrawingAfter] = [false, true];
  else if (cmd.to === "drawing") {
    if (!r.doc.drawings?.length) await run("výkres auto");
    [r.openDrawingAfter, r.closeDrawingAfter] = [true, false];
  } else {
    const m = familyMembers(r.doc).find((x) => x.id === cmd.to);
    if (m && m.state === "none") {
      if (cmd.to !== "step" && !r.doc.drawings?.length) await run("výkres auto");
      await run(cmd.to === "step" ? "export step" : `výkres export ${cmd.to}`);
    }
  }
  show(ctx);
}

export async function familyCmd(ctx: OpCtx, cmd: FamilyCmd): Promise<void> {
  if (cmd.op === "show") return show(ctx);
  if (cmd.op === "update") return update(ctx);
  if (cmd.op === "go") return go(ctx, cmd);
  const f = await runFix(ctx, `nastavení familyAuto ${cmd.on ? "ano" : "ne"}`);
  if (!f.ran) throw new Error(tr("rodina automatika: nastavení se neuložilo"));
  show(ctx);
}
