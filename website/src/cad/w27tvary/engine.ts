/** TV27: příprava prvků práce s tělesy v textovém běhu – názvy těles z čísel, odkazy s tělesem a otiskem jako po kliknutí. */
import { bodiesAt, bodyRef } from "../bodies";
import { tr } from "../i18n";
import type { TopologyResult } from "../kernel-protocol";
import type { Ref, Sig } from "../refs";
import type { CadDoc, Feature } from "../types";
import type { PlaceData } from "./place";
import { quiet } from "../w28hlaseni/quiet";

const PLACE = "body.place";
const DROP = "body.delete";

/** název / číslo tělesa → skutečný název; mazané aktivní těleso předá aktivitu jinému */
export function prepareBodies(f: Feature, d: CadDoc): void {
  if (f.type !== "ext" || (f.ext !== PLACE && f.ext !== DROP)) return;
  const bs = bodiesAt(d);
  const want = String(f.data?.body ?? "");
  const name = bodyRef(bs.names, want) ?? (want ? null : bs.active);
  if (!name) throw new Error(tr("těleso „{0}“ v dílu není – tělesa: {1}", want, bs.names.map((n, i) => `${i + 1} „${n}“`).join(", ")));
  f.data = { ...f.data, body: name };
  if (f.ext === DROP) {
    const other = bs.names.find((n) => n !== name);
    if (!other) throw new Error(tr("Díl má jediné těleso – smažte prvky v historii, ze kterých vzniklo."));
    if (name === bs.active) f.body = other;
  } else delete f.body;
}

/** odkaz z textu (číslo přes všechna tělesa) → těleso, místní číslo a otisk */
export async function anchorPlaceRefs(f: Feature, d: CadDoc, k: { topology: (d: CadDoc) => Promise<TopologyResult | null>; refInfo?: (d: CadDoc, r: Ref) => Promise<{ sig: Sig | null } | null> }): Promise<void> {
  if (f.type !== "ext" || f.ext !== PLACE) return;
  const data = f.data as unknown as PlaceData;
  if (!data.pairs?.some((p) => [p.a, p.b].some((r) => r && "index" in r && !(r as { body?: string }).body))) return;
  const t = await k.topology(d);
  const bodies = t?.bodies ?? [];
  if (bodies.length < 2) throw new Error(tr("Umístit k potřebuje dvě tělesa. Druhé vložíte příkazem vložit \"Díl\", nebo tvarem s operací nové."));
  const anchor = async (r: Ref | null): Promise<Ref | null> => {
    if (!r || (r.kind !== "face" && r.kind !== "edge") || (r as { body?: string }).body) return r;
    const [s, n] = r.kind === "face" ? (["faceStart", "faceCount"] as const) : (["edgeStart", "edgeCount"] as const);
    const b = bodies.find((x) => r.index >= x[s] && r.index < x[s] + x[n]);
    if (!b) throw new Error(tr("{0} v dílu není – čísla ploch a hran vypíše „výpis“", `${r.kind === "face" ? "F" : "E"}${r.index + 1}`));
    const local = { kind: r.kind, index: r.index - b[s] } as Ref;
    // jádro drží složený tvar z `topology` výše – číslo přes všechna tělesa
    const sig = (await k.refInfo?.(d, { kind: r.kind, index: r.index } as Ref).catch((bug0) => quiet(bug0, "engine.sig", null)))?.sig ?? undefined;
    return { ...local, body: b.name, ...(sig ? { sig } : {}) } as Ref;
  };
  const pairs = [];
  for (const p of data.pairs) {
    let [a, b] = [await anchor(p.a), await anchor(p.b)];
    // pořadí v textu nevadí: na prvním místě je plocha posouvaného tělesa
    if ((b as { body?: string } | null)?.body === data.body && (a as { body?: string } | null)?.body !== data.body) [a, b] = [b, a];
    pairs.push({ ...p, a, b });
  }
  f.data = { ...f.data, pairs };
}
