/** `2d …`: 2D výkres (cad/draft/agent.ts) – `2d nový` = nová záložka, ostatní příkazy nad otevřeným 2D výkresem. */
import { b64ToBytes } from "../../blobs";
import { flush, runOf, startDoc } from "../run-doc";
import { startRunDoc, type RunDocStart } from "../runs";
import { coded, say, type OpHandler } from "./util";
import { isCode } from "../codes";
import { originForDraftFiles, stampDraftOutput } from "../../w26vyroba/draft-origin";
import { nearModel } from "../../w27rucne/near-model";
import type { CadDoc } from "../../types";
import { deliverFileLink } from "../link-qr";

/** soubor příkazu 2D výkresu (`2d export dwg|dxf`, `2d tisk`, `2d wblock`, `2d atrext` …) z `results[].data.file` */
type DraftFile = { name: string; mime: string; text?: string; base64?: string; link?: boolean };

/** dokumenty relace; rozepsaný dokument běhu nahradí svou záložku, nový 2D list se přidá (model v záložce nesmí zmizet) */
const openDocs = (docs: CadDoc[], base: CadDoc, now: CadDoc): CadDoc[] =>
  base === now || docs.includes(now) ? docs : (base.kind === "draft") === (now.kind === "draft") && base.name === now.name ? docs.map((d) => (d === base ? now : d)) : [...docs, now];

export const draftOp: OpHandler<"draft"> = async (op, ctx) => {
  const r = runOf(ctx);
  // rozepsaný díl téhož běhu ještě není v záložce – pro porovnání revize zdrojového modelu platí jeho nynější stav
  const [start, base] = [r.doc, ctx.ws.present()];
  // druhá dávka DD27: připojené výkresy, PDF a CTB z příloh běhu
  (await import("../../draft/w27vykres2d/attach-files")).setDraftHost({ file: async (n) => (await ctx.host.inputs.read(n)).data, ...(ctx.host.pdfjs ? { pdfjs: ctx.host.pdfjs } : {}) });
  const res = await (await import("../../draft/agent")).applyDraftText(r.doc, op.text, { docs: () => openDocs(ctx.ws.listDocs().map((x) => x.doc), base, start), ...(ctx.host.now ? { now: ctx.host.now } : {}), nearModel: () => nearModel(ctx.host) });
  let st: RunDocStart | null = null;
  if (res.newDoc) {
    await flush(ctx);
    r.currentBody = null;
    st = await startRunDoc(ctx, res.newDoc, { origin: "new" }); // `2d nový "A"` podruhé = záložka „A“ z dřívějšího běhu (engine/runs.ts)
  } else if (res.into) {
    // skica z výkresu do otevřeného dílu (DD27-10): přepne na jeho záložku, jeden krok historie
    await flush(ctx);
    r.currentBody = null;
    const tab = ctx.ws.tabs().find((t) => t.kind === "part" && t.title === res.into!.from.name);
    if (tab) await ctx.ws.activate(tab.id);
    startDoc(ctx, res.into.doc, { openNew: !tab });
  } else if (res.changed) {
    r.doc = res.doc;
    r.changed = true;
  }
  // dávka navazujících řádků `2d …` je jedna operace: každý záznam protokolu jde na řádek skriptu, ze kterého je (TXT-04)
  const at = (k: number) => op.lines?.[res.logSrc[k] ?? 0] ?? op.line;
  for (let k = 0; k < res.log.length; ) {
    let e = k + 1;
    while (e < res.log.length && at(e) === at(k)) e++;
    ctx.line = at(k);
    for (let i = k; i < e; ) {
      const c = res.logCode?.[i];
      if (c && isCode(c)) {
        coded(ctx, c, { text: res.log[i].replace(/^[✗⚠]\s*/, "") }); // kolo 18 (fronta): ✗ s kódem pravidla textu; Q26-12: ⚠ s kódem
        i++;
        continue;
      }
      let j = i + 1;
      while (j < e && !(res.logCode?.[j] && isCode(res.logCode[j]))) j++;
      say(ctx, ...res.log.slice(i, j));
      i = j;
    }
    k = e;
  }
  ctx.line = op.line;
  st?.report();
  // Textová cesta nemá GUI (`ui.download` chybí v CLI i v enginu prohlížeče): soubor, který příkaz vyrobil, doručí hostitel
  // (CLI = výstupní složka + řádek F protokolu, prohlížeč = stejný FileSink jako `výkres export …`). Dřív hlásil ✓ bez souboru.
  const origin = await originForDraftFiles(ctx, res.results);
  for (const x of res.results) {
    const f = x.ok ? (x.data?.file as DraftFile | undefined) : undefined;
    if (!f || (f.text === undefined && !f.base64)) continue;
    const data0 = f.text !== undefined ? new TextEncoder().encode(f.text) : b64ToBytes(f.base64!);
    const st = origin ? await stampDraftOutput(f.name, data0, origin) : null;
    if (st?.note) say(ctx, `ℹ ${st.note}`);
    const data = st?.data ?? data0;
    if (f.link) {
      await deliverFileLink(ctx, { name: f.name, mime: f.mime, data, format: f.name.split(".").pop()?.toLowerCase() ?? "bin" }); // vlna 25 A09: `2d tisk odkaz`
      continue;
    }
    const o = (await import("../../w25cli16/draft-out")).draftOutName(ctx.host.files, f.name, r.doc.name); // kolo 16 (CLI16-02): bez tichého přepisu
    if (o.note) say(ctx, o.note);
    await ctx.host.files.write({ name: o.name, mime: f.mime, data, doc: r.doc.name, format: f.name.split(".").pop()?.toLowerCase() ?? "bin" });
  }
};
