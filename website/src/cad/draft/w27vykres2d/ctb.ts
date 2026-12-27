/**
 * Tabulka stylů tisku CTB (AutoCAD): barva prvku určí tloušťku, barvu a zesvětlení na papíře. Čte se jen to, co mění výsledek
 * v PDF, PNG a SVG; vzory výplní, zakončení čar a pera plotru ne. Tabulka se uloží do výkresu, tisk ji vezme stylem „ctb“.
 */
import { tr } from "../../i18n";
import { registerCommand } from "../commands";
import { fileBytes, pickFiles } from "./attach-files";
import { shopNumber } from "./measure";
import type { CtbPen, CtbTable, RGB } from "./pen";

async function inflate(b: Uint8Array): Promise<Uint8Array> {
  const s = new Blob([b as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate"));
  const r = s.getReader();
  const out: Uint8Array[] = [];
  let n = 0;
  try {
    for (;;) {
      const { done, value } = await r.read();
      if (done) break;
      out.push(value);
      n += value.length;
      if (n > 4e6) throw new Error("size");
    }
  } catch (e) {
    // za daty bývá výplň – co se rozbalilo, stačí
    if (!n || (e as Error).message === "size") throw e;
  }
  const all = new Uint8Array(n);
  let o = 0;
  for (const p of out) (all.set(p, o), (o += p.length));
  return all;
}

type Node = { [k: string]: string | Node };
function tree(text: string): Node {
  const root: Node = {};
  const st: Node[] = [root];
  for (const raw of text.split(/\r?\n/)) {
    const l = raw.replace(/\0+$/, "").trim();
    const open = /^([^={]+)\{$/.exec(l);
    if (open) {
      const n: Node = {};
      st[st.length - 1][open[1]] = n;
      st.push(n);
    } else if (l === "}") {
      if (st.length > 1) st.pop();
    } else {
      const i = l.indexOf("=");
      if (i > 0) st[st.length - 1][l.slice(0, i)] = l.slice(i + 1).replace(/^"/, "").replace(/^(-?[\d.]+) \(.*$/, "$1");
    }
  }
  return root;
}
const rgb = (v: number): RGB => [(v >> 16) & 255, (v >> 8) & 255, v & 255];

/** soubor .ctb → pera podle barvy 1–255 (jen ta, která něco mění) */
export async function readCtb(name: string, bytes: Uint8Array): Promise<CtbTable> {
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 60));
  if (!/^PIAFILEVERSION/.test(head)) throw new Error(tr("„{0}“ není tabulka stylů tisku", name));
  if (/STBVER/i.test(head) || /\.stb$/i.test(name)) throw new Error(tr("„{0}“ je tabulka pojmenovaných stylů (STB), program čte tabulky podle barev (CTB)", name));
  let t: Node;
  try {
    // za hlavičkou jsou tři čísla po 4 bajtech, některé programy je píší po 8
    const at = [60, 72].find((i) => bytes[i] === 0x78) ?? 60;
    t = tree(new TextDecoder("latin1").decode(await inflate(bytes.subarray(at))));
  } catch {
    throw new Error(tr("tabulku „{0}“ nejde přečíst, soubor je poškozený", name));
  }
  const styles = t.plot_style;
  if (!styles || typeof styles === "string") throw new Error(tr("tabulku „{0}“ nejde přečíst, soubor je poškozený", name));
  const lws = (typeof t.custom_lineweight_table === "object" ? t.custom_lineweight_table : {}) as Record<string, string>;
  const factor = t.apply_factor === "TRUE" ? Number(t.scale_factor) || 1 : 1;
  const pens: Record<number, CtbPen> = {};
  for (const [k, s] of Object.entries(styles)) {
    if (typeof s === "string") continue;
    const aci = Number(k) + 1;
    if (!(aci >= 1 && aci <= 255)) continue;
    const p: CtbPen = {};
    const col = Number(s.color ?? -1);
    // −1 a −1006632961 = barva objektu
    if (col !== -1 && col !== -1006632961) p.c = rgb(Number(s.mode_color ?? col));
    if (Number(s.color_policy ?? 1) & 2) p.gray = true;
    const lw = Number(lws[String(s.lineweight)] ?? 0) * factor;
    if (Number(s.lineweight) > 0 && lw > 0) p.lw = +lw.toFixed(3);
    const sc = Number(s.screen ?? 100);
    if (sc >= 0 && sc < 100) p.screen = sc;
    if (Object.keys(p).length) pens[aci] = p;
  }
  return { name: name.split(/[\\/]/).pop()!, pens };
}

/** kolik barev tabulka mění a jaké tloušťky dává (pro hlášku a agenty) */
export function ctbSummary(t: CtbTable): string {
  const by = new Map<number, number[]>();
  for (const [a, p] of Object.entries(t.pens)) if (p.lw) by.set(p.lw, [...(by.get(p.lw) ?? []), Number(a)]);
  return [...by].sort((x, y) => x[1][0] - y[1][0]).slice(0, 8).map(([lw, a]) => `${tr("barva")} ${a.slice(0, 4).join(", ")}${a.length > 4 ? " …" : ""} = ${shopNumber(lw)} mm`).join("; ");
}

registerCommand({
  id: "PLOTTABLE",
  names: { cs: ["tabulka-tisku"], en: ["plottable", "ctb"], de: ["plotstiltabelle"] },
  group: "output",
  desc: () => tr("načte tabulku stylů tisku .ctb: tloušťky a barvy čar v PDF, PNG a SVG pak určí barva prvku; zrušit ji odebere"),
  usage: () => tr("tabulka-tisku \"dilna.ctb\" [base64] | tabulka-tisku zrušit"),
  async: async (c, a) => {
    if (!a[0]) {
      if (c.interactive && pickFiles(".ctb", false, "PLOTTABLE")) return;
      const t = c.tx.model.ctb;
      c.out("ctb", t ?? null);
      return c.log(t ? tr("tabulka tisku „{0}“: {1}", t.name, ctbSummary(t) || tr("tloušťky podle prvků")) : tr("výkres tabulku tisku nemá – tabulka-tisku \"soubor.ctb\""));
    }
    if (/^(zrusit|zrušit|off|none|entfernen|aus)$/i.test(a[0])) {
      c.tx.setModel((m) => ({ ...m, ctb: undefined }));
      return c.log(tr("✓ tabulka tisku odebrána, tiskne se podle nastavení výkresu"));
    }
    const t = await readCtb(a[0], await fileBytes(a[0], a[1]));
    c.tx.setModel((m) => ({ ...m, ctb: t }));
    c.out("ctb", t);
    c.log(tr("✓ tabulka tisku „{0}“ načtena, mění {1} barev{2}", t.name, Object.keys(t.pens).length, ctbSummary(t) ? `: ${ctbSummary(t)}` : ""));
    c.log(tr("V okně Uložit PDF je zvolené Podle tabulky; textem: tisk ctb"));
  },
});
