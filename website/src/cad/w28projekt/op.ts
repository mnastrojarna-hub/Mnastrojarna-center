/** Provedení `export celý projekt` (vlna 28, PR28-02, PR28-04) – stejně v okně, konzoli, CLI a MCP. */
import type { OutFile } from "../engine/protocol-types";
import type { OpCtx } from "../engine/ops/registry";
import { modelId } from "../doc-outputs";
import type { CadDoc } from "../types";
import { leakText, pickNotes, sharePick } from "./share-pick";
import { runOf } from "../engine/run-doc";
import { ensureDocBlobs } from "../blobs";
import { readZip } from "../formats/zip";
import { tr } from "../i18n";
import { formatsOf, pickKeys, type ProjectCmd, type ProjectPick } from "./cmd";
import { projectItems, type ItemType, type ProjectItem } from "./inventory";
import { attachedText, countItems, countKv, countText, lostText, sameCount, wholeProject } from "./whole";
import { cleanName, ProjectPack, type PackProgress } from "./pack";

const word = (t: ItemType): string => (t === "assembly" ? tr("sestava") : t === "part" ? tr("díl") : t === "drawing" ? tr("výkres") : tr("2D výkres"));

/** průběh pro okno exportu */
const watchers = new Set<(p: PackProgress | null) => void>();
export const onProjectProgress = (fn: (p: PackProgress | null) => void): (() => void) => (watchers.add(fn), () => void watchers.delete(fn));
const tell = (p: PackProgress | null) => watchers.forEach((f) => f(p));

/** přerušený balík: tentýž příkaz nad týmž projektem pokračuje */
let held: { key: string; pack: ProjectPack } | null = null;

export function listLines(items: readonly ProjectItem[]): string[] {
  return items.map((x, i) => `${"  ".repeat(x.depth)}#${i + 1} ${x.name}${x.number ? ` (${x.number})` : ""} · ${word(x.type)}${x.count > 1 ? ` · ${x.count}×` : ""}${x.sheets ? ` · ${tr("listů {0}", x.sheets)}` : ""}${x.stale ? ` · ${tr("starší než model")}` : ""}`);
}

export type ProjectOut = { console(line: string): void; /** řádek soupisu do protokolu (GPT ho vidí i ve stručném) */ item(payload: string): void; ok(text: string): void; warn(text: string): void; error(text: string): void; deliver(f: { name: string; mime: string; data: Uint8Array; format: string }, what: string): Promise<OutFile | null> };

export async function projectCmd(ctx: OpCtx, cmd: ProjectCmd, out: ProjectOut): Promise<void> {
  const w = wholeProject(runOf(ctx).doc, ctx.ws); // i výkresy dílů a podsestav nakreslené v záložkách (KT28-19)
  const d = w.doc;
  const items = projectItems(d);
  if (cmd.act === "list") {
    listLines(items).forEach((l, i) => {
      out.console(l);
      out.item(`#${i + 1} ${items[i].type} "${items[i].name.replace(/"/g, "'")}"${items[i].count > 1 ? ` n=${items[i].count}` : ""} depth=${items[i].depth}`);
    });
    out.ok(tr("soupis projektu: položek {0}", items.length));
    return;
  }
  if (attachedText(w)) out.console(`  ${attachedText(w)}`);
  if (lostText(w)) out.warn(lostText(w));
  const keys = pickKeys(items, cmd.pick);
  const formats = formatsOf(cmd.formats);
  await ensureDocBlobs(d);
  const key = JSON.stringify([d.name, modelId(d).sig, [...keys], formats]);
  const pack = held?.key === key ? held.pack : new ProjectPack(d, keys, formats, items);
  if (!pack.total) throw new Error(tr("export celý projekt: výběru neodpovídá žádný soubor – změňte výběr nebo formáty"));
  held = { key, pack };
  if (pack.ready) out.console(tr("  pokračuji: hotovo už {0} z {1}", pack.ready, pack.total));
  let r;
  try {
    r = await pack.run(ctx.host, ctx.ws, {
      signal: (ctx.opts as { signal?: AbortSignal } | undefined)?.signal,
      progress: (p) => {
        ctx.host.phase?.("export:projekt", `${p.done}/${p.total} ${p.name} ${p.format.toUpperCase()}`.trim());
        tell(p);
      },
    });
  } finally {
    tell(null);
  }
  held = null; // hotovo
  const bad = r.lines.filter((l) => l.errors.length);
  const weak = r.lines.filter((l) => !l.errors.length && l.warnings.length);
  for (const l of bad) out.error(tr("„{0}“ {1}: {2}", l.item.name, l.format.toUpperCase(), l.errors.join(" · ")));
  for (const l of weak) out.warn(tr("„{0}“ {1}: {2}", l.item.name, l.format.toUpperCase(), l.warnings.join(" · ")));
  if (!r.files) return;
  const name = cmd.name ? `${cleanName(cmd.name.replace(/\.zip$/i, ""))}.zip` : r.name;
  const data = new Uint8Array(await r.zip.arrayBuffer());
  const file = await out.deliver({ name, mime: "application/zip", data, format: "zip" }, tr("celý projekt, souborů {0}{1}", r.files, bad.length ? tr(", nepovedlo se {0}", bad.length) : ""));
  if (!file) return;
  // archiv se znovu přečte: počet souborů i rozbalený obsah každého z nich (modely si zpětným načtením zkontroloval už jejich export)
  let whole = true;
  const back = readZip(data.buffer as ArrayBuffer);
  for (const x of back) whole &&= (await x.read()).length === pack.names.get(x.name);
  whole &&= back.length === pack.names.size;
  file.check = { ok: whole && !bad.length, text: tr("kontrola ZIP: znovu přečteno souborů {0}{1}", back.length, whole ? "" : tr(" – archiv je poškozený")) };
  if (whole) out.ok(file.check.text);
  else out.error(file.check.text);
  // kolik dílů, podsestav a výkresů má být a kolik jich v balíku opravdu je (položka jen se všemi svými soubory)
  const want = new Set(pack.want.map((x) => x.key));
  const failed = new Set(r.lines.filter((l) => !l.files.length || l.short || l.files.some((f) => !pack.names.has(f))).map((l) => l.item.key));
  const all = countItems(items.filter((x) => want.has(x.key)));
  const got = countItems(items.filter((x) => want.has(x.key) && !failed.has(x.key)));
  const same = whole && sameCount(all, got);
  out.item(`want=${countKv(all)} zip=${countKv(got)} complete=${same ? 1 : 0}`);
  if (same) out.ok(tr("balík je úplný: {0}", countText(got)));
  else out.error(tr("balík není úplný – má být {0}; je {1}", countText(all), countText(got)));
}

/** `sdílet jen …`: dokument jen s vybraným; zmínka o nevybrané položce bez souhlasu = chyba, nic neodejde */
export async function pickedToShare(doc: CadDoc, pick: ProjectPick, agreed: boolean): Promise<{ doc: CadDoc; notes: string[] }> {
  await ensureDocBlobs(doc);
  const items = projectItems(doc);
  const p = sharePick(doc, pickKeys(items, pick), items);
  if (p.leaks.length && !agreed) throw new Error(tr("{0}. Nic se neodeslalo – upravte texty, nebo sdílení potvrďte slovem „souhlasím“.", leakText(p)));
  return { doc: p.doc, notes: [...pickNotes(p), ...(p.leaks.length ? [leakText(p)] : [])] };
}
