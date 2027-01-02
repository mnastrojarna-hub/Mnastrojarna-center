/** ZV28-05: rada ke kolizi slovy, strojovým řádkem a příkazem, který se dá rovnou vložit (čistě, bez jádra). */
import { fmtPt, leafLabel, nf } from "../clash-report";
import { tr } from "../i18n";
import type { CadDoc } from "../types";
import type { ClashAdvice, ClashFace, ClashFix } from "./kolize-typ";

const n3 = (v: number) => nf(v, 3);
/** číslo do příkazu: tečka, bez exponentu */
const c = (v: number) => String(Math.round(v * 1e6) / 1e6 + 0);
const q = (s: string) => `"${s.replace(/["\r\n]/g, "'")}"`;

/** odkaz na komponentu pro příkaz: přezdívka, jednoznačný název, jinak pořadí */
function ref(doc: CadDoc, id: string): string {
  const comps = doc.components ?? [];
  const i = comps.findIndex((x) => x.id === id);
  const x = comps[i];
  if (!x) return q("?");
  const named = (s: string) => comps.filter((y) => y.name.toLowerCase() === s.toLowerCase() || y.alias?.toLowerCase() === s.toLowerCase()).length === 1;
  return x.alias && named(x.alias) ? q(x.alias) : named(x.name) && !/["\r\n]/.test(x.name) ? q(x.name) : q(`#${i + 1}`);
}

export function causeText(a: Pick<ClashAdvice, "cause" | "args">): string {
  const [p = 0, s = 0] = a.args;
  switch (a.cause) {
    case "duplicate": return tr("tentýž díl je vložený dvakrát na stejné místo");
    case "gear": return tr("ozubená kola jsou moc blízko – osová vzdálenost {0} mm, podle modulu a zubů má být {1} mm", n3(p), n3(s));
    case "head": return tr("hlava Ø{0} nemá zahloubení, sedí {1} mm v materiálu", n3(p), n3(s));
    case "oversize": return tr("hřídel Ø{0} je větší než díra Ø{1}", n3(p), n3(s));
    case "bottom": return tr("dřík Ø{1} je o {0} mm delší než díra", n3(p), n3(s));
    case "offaxis": return tr("osy hřídele a díry nejsou v jedné přímce, rozdíl {0} mm", n3(p));
    case "nohole": return tr("v dílu chybí díra pro Ø{0} v délce {1} mm", n3(p), n3(s));
    case "turned": return tr("díl je pootočený o {0}°", n3(p));
    case "inside": return tr("díl je celý uvnitř druhého dílu");
    case "small": return tr("malý přesah {0} mm – rozměr nebo zaokrouhlená poloha", n3(p));
    default: return tr("díl je zasunutý do druhého");
  }
}
function faceText(f: ClashFace): string {
  const k = f.kind === "cylinder" ? (f.bore ? tr("díra Ø{0}", n3(f.d ?? 0)) : tr("válec Ø{0}", n3(f.d ?? 0))) : tr("rovina {0}", axis(f.dir ?? [0, 0, 1]));
  return f.n ? `F${f.n} (${k})` : k;
}
function axis(d: readonly number[]): string {
  const i = d.findIndex((v) => Math.abs(v) > 0.99999);
  return i < 0 ? `[${d.map((v) => nf(v, 2)).join("; ")}]` : `${d[i] < 0 ? "−" : "+"}${"XYZ"[i]}`;
}
const facesText = (l: ClashFace[]) => l.slice(0, 2).map(faceText).join(", ") + (l.length > 2 ? ` +${l.length - 2}` : "") || "–";

/** příkazy rady (řádky skriptu); prázdné = komponenta je uvnitř podsestavy, mění se tam */
export function fixCommands(doc: CadDoc, f: ClashFix): string[] {
  if (f.comp.length > 1) return [];
  const r = ref(doc, f.comp[0]);
  if (f.kind === "remove") return [`sestava odebrat ${r}`];
  if (f.kind === "move") return [`sestava komponenta ${r} posun ${f.by.map(c).join(" ")}`];
  if (f.kind === "turn") return [`sestava komponenta ${r} otočení ${f.rotation.map(c).join(" ")}${f.by ? ` posun ${f.by.map(c).join(" ")}` : ""}`];
  return [`sestava upravit ${r}`, `díra ${c(f.d)} hloubka ${c(f.depth)} dno ploché v ${f.at.map(c).join(" ")} směr ${f.dir.map(c).join(" ")}`, "sestava hotovo"];
}
export function fixText(doc: CadDoc, f: ClashFix): string {
  const name = leafLabel(doc, f.comp);
  const inner = f.comp.length > 1 ? ` ${tr("(uvnitř podsestavy – uprav ji tam)")}` : "";
  switch (f.kind) {
    case "remove": return tr("odeber „{0}“", name) + inner;
    case "move": return tr("posuň „{0}“ o {1} mm", name, fmtPt(f.by)) + inner;
    case "turn": return (f.by ? tr("natoč „{0}“ na {1}° a posuň o {2} mm", name, fmtPt(f.rotation), fmtPt(f.by)) : tr("natoč „{0}“ na {1}°", name, fmtPt(f.rotation))) + inner;
    default: return tr("vyvrtej v „{0}“ díru Ø{1} do hloubky {2} mm", name, n3(f.d), n3(f.depth)) + inner;
  }
}
/** aktivní vazby komponenty: posun by při dalším přepočtu vrátily */
export function heldBy(doc: CadDoc, f: ClashFix): string[] {
  if (f.kind === "remove" || f.kind === "hole" || f.comp.length > 1) return [];
  return (doc.mates ?? []).filter((m) => !m.suppressed && (m.a.compId === f.comp[0] || m.b.compId === f.comp[0])).map((m) => m.name || `#${(doc.mates ?? []).indexOf(m) + 1}`);
}

/** řádky k nálezu: příčina, plochy, ověřená rada s příkazem */
export function adviceLines(doc: CadDoc, a: ClashAdvice): string[] {
  const la = leafLabel(doc, a.aPath);
  const lb = leafLabel(doc, a.bPath);
  // první řádek s jednou mezerou: výpis pak zůstane pohromadě jako jeden záznam protokolu
  const out = [` ${tr("nejspíš: {0}", causeText(a))} · ${tr("plochy")} „${la}“ ${facesText(a.facesA)} × „${lb}“ ${facesText(a.facesB)}${a.out !== undefined ? ` · ${tr("nejkratší cesta ven {0} mm", n3(a.out))}` : ""}`];
  a.fixes.forEach((f, i) => {
    const cmd = fixCommands(doc, f);
    out.push(`  ${i ? tr("nebo") : tr("rada (vyzkoušená, průnik po ní zmizí)")}: ${fixText(doc, f)}${cmd.length ? ` – ${cmd.join(" ⏎ ")}` : ""}`);
  });
  if (!a.fixes.length) out.push(`  ${tr("rada: samotným posunem ani převrtáním se průnik neodstranil – uprav tvar dílu v místě kolize")}`);
  const held = a.fixes[0] ? heldBy(doc, a.fixes[0]) : [];
  if (held.length) out.push(`  ${tr("pozor: polohu drží vazby {0} – uprav hodnotu vazby, jinak se posun při přepočtu vrátí", held.slice(0, 4).map((m) => `„${m}“`).join(", "))}`);
  if (a.hits?.length) out.push(`  ${tr("pozor: po posunu by díl narazil do {0}", a.hits.map((p) => `„${leafLabel(doc, p)}“`).join(", "))}`);
  return out;
}
/** strojový řádek rady (stejný ve všech jazycích) */
export function adviceKv(doc: CadDoc, a: ClashAdvice): string {
  const cmd = a.fixes[0] ? fixCommands(doc, a.fixes[0]).join("\\n").replace(/"/g, "'") : "";
  const faces = (l: ClashFace[]) => l.filter((f) => f.n).map((f) => `F${f.n}`).join(",") || "-";
  return `a="${leafLabel(doc, a.aPath)}" b="${leafLabel(doc, a.bPath)}" cause=${a.cause}${a.args.length ? ` args=${a.args.map(c).join(",")}` : ""} faces-a=${faces(a.facesA)} faces-b=${faces(a.facesB)} out=${a.out === undefined ? "?" : c(a.out)} fix=${a.fixes[0]?.kind ?? "none"} verified=${a.fixes.length ? 1 : 0}${a.hits?.length ? ` hits=${a.hits.length}` : ""}${heldBy(doc, a.fixes[0] ?? { kind: "remove", comp: [] }).length ? " held=mates" : ""}${cmd ? ` cmd="${cmd}"` : ""}`;
}
