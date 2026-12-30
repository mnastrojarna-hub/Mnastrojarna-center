/** Vlna 28 (RZ28-01, 02): vlastní razítko jako soubor pro kolegy a jako jedno slovo do textového příkazu a skriptu. */
import { b64ToBytes, bytesToB64 } from "../blobs";
import { tr } from "../i18n";
import type { TitleLogo } from "../title-block";
import { prepareLogo } from "../title-logo";
import { quiet } from "../w28hlaseni/quiet";
import { cleanLayout, type TitleLayout } from "./layout";

const APP = "mcad-title-block";
export type LayoutRec = { name: string; layout: TitleLayout; logo?: TitleLogo; company?: string };

/** obrys obrázku (pro DXF a DWG) se nepřenáší – je velký a spočítá se znovu */
const bare = <T extends { trace?: unknown }>(g: T): T => {
  const { trace: _t, ...rest } = g;
  return rest as T;
};
const slim = (l: TitleLayout): TitleLayout => ({ ...l, cells: l.cells.map((c) => (c.img ? { ...c, img: bare(c.img) } : c)) });

export const layoutFile = (rec: LayoutRec): { name: string; text: string } => ({
  name: `${rec.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "razitko"}.razitko.json`,
  text: JSON.stringify({ app: APP, version: 1, name: rec.name, layout: slim(rec.layout), ...(rec.logo ? { logo: bare(rec.logo) } : {}), ...(rec.company ? { company: rec.company } : {}) }),
});

const full = async (g: TitleLogo): Promise<TitleLogo> => (g.trace ? g : prepareLogo(g.svg ?? g.src, g.name).then((r) => r.logo, (e) => quiet(e, "razitko.image", g)));
/** doplní obrázkům obrys pro DXF a DWG */
export async function withTraces(l: TitleLayout): Promise<TitleLayout> {
  if (!l.cells.some((c) => c.img && !c.img.trace)) return l;
  return { ...l, cells: await Promise.all(l.cells.map(async (c) => (c.img ? { ...c, img: await full(c.img) } : c))) };
}

/** razítko ze souboru; cizí nebo poškozený soubor = chyba, nic se nezmění */
export async function readLayoutFile(text: string, file = ""): Promise<LayoutRec> {
  let j: { app?: unknown; name?: unknown; layout?: unknown; logo?: unknown; company?: unknown };
  try {
    j = JSON.parse(text) as typeof j;
  } catch {
    throw new Error(tr("razítko „{0}“: soubor není platný JSON", file));
  }
  const l = j?.app === APP ? cleanLayout(j.layout) : null;
  if (!l) throw new Error(tr("„{0}“ není soubor vlastního razítka MCADu", file));
  // logo projde stejnou kontrolou jako obrázek políčka
  const logo = cleanLayout({ cols: [10], rows: [10], cells: [{ r: 0, c: 0, img: j.logo }] })?.cells[0].img;
  return { name: typeof j.name === "string" ? j.name.trim().slice(0, 80) : "", layout: await withTraces(l), ...(logo ? { logo: await full(logo) } : {}), ...(typeof j.company === "string" && j.company.trim() ? { company: j.company.trim().slice(0, 200) } : {}) };
}

const HEAD = "data:application/json;base64,";
export const isLayoutToken = (s: string) => s.startsWith(HEAD);
/** rozvržení jako hodnota `vzhled="…"` (skript, šablona hlavičky) */
export const layoutToken = (l: TitleLayout): string => HEAD + bytesToB64(new TextEncoder().encode(JSON.stringify(slim(l))));
export async function layoutFromToken(s: string): Promise<TitleLayout> {
  const v = ((): unknown => {
    try {
      return JSON.parse(new TextDecoder().decode(b64ToBytes(s.slice(HEAD.length))));
    } catch (e) {
      return quiet(e, "razitko.token", null);
    }
  })();
  const l = cleanLayout(v);
  if (!l) throw new Error(tr("vzhled razítka v příkazu nejde přečíst"));
  return withTraces(l);
}
/** stejné rozvržení (bez ohledu na obrysy obrázků) */
export const sameLayout = (a: TitleLayout | null | undefined, b: TitleLayout | null | undefined) => (a && b ? a === b || JSON.stringify(slim(a)) === JSON.stringify(slim(b)) : !a === !b);
