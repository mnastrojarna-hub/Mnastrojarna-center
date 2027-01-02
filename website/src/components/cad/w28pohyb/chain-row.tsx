"use client";
/** KT28-18: u vazby Ozubení s řetězovými koly nebo řemenicemi – založí řetěz / řemen po dráze, ukáže počet článků a přebytek délky. */
import { useEffect, useState } from "react";
import { tr } from "@/cad/i18n";
import type { CadDoc, Mate } from "@/cad/types";
import { quiet } from "@/cad/w28hlaseni/quiet";
import { evalNumText } from "@/cad/w25gui18/num-expr";
import { getNumScope } from "@/cad/w25gui18/num-scope";
import { cn } from "@/lib/cn";

const tableWheel = (doc: CadDoc, id: string) => wheels(doc).some(({ c }) => c.id === id);
type Kind = "auto" | "chain" | "toothed" | "v" | "flat";
const PROFILE: Record<Kind, string> = { auto: "", chain: "08B", toothed: "5M", v: "SPA", flat: "50x3" };
const wheels = (doc: CadDoc) => (doc.components ?? []).map((c, i) => ({ c, i })).filter(({ c }) => c.source.kind === "part" && c.source.doc.features.some((f) => f.type === "ext" && (f.ext === "gear.sprocket" || f.ext === "gear.pulley")));

export function ChainRow({ m, doc, belt, onRun }: { m: Mate; doc: CadDoc; belt: boolean; onRun: (text: string) => void }) {
  const ch = doc.chains?.find((c) => c.mate === m.id);
  const [lines, setLines] = useState<string[]>([]);
  const [count, setCount] = useState("");
  const [err, setErr] = useState("");
  const idle0 = ch?.wheels.find((w) => ch.idlers?.includes(w.comp));
  const [idler, setIdler] = useState<string | null>(null);
  const [side, setSide] = useState<string | null>(null);
  const [keep, setKeep] = useState<boolean | null>(null);
  // vlastní kola: druh, profil a hodnota za kolem (průměr u hladkého řemene, zuby u řetězu a ozubeného řemene)
  const typed0: Kind = ch?.typed ? (ch.smooth ? (ch.smooth.v ? "v" : "flat") : ch.kind === "chain" ? "chain" : "toothed") : tableWheel(doc, m.a.compId) && tableWheel(doc, m.b.compId) ? "auto" : belt ? "flat" : "chain";
  const [kindSel, setKindSel] = useState<Kind | null>(null);
  const kind = kindSel ?? typed0;
  const smooth = kind === "v" || kind === "flat";
  const [profile, setProfile] = useState<string | null>(null);
  const prof = profile ?? (kindSel && kindSel !== typed0 ? PROFILE[kind] : ch?.typed ? ch.label.replace("×", "x") : PROFILE[kind]);
  const val0 = (id: string) => { const o = kindSel && kindSel !== typed0 ? undefined : ch?.wheels.find((w) => w.comp === id)?.own; return String((smooth ? o?.d : o?.z) ?? ""); };
  const [vals, setVals] = useState<[string | null, string | null]>([null, null]);
  const val = (i: 0 | 1) => vals[i] ?? val0(i ? m.b.compId : m.a.compId);
  const [length, setLength] = useState("");
  const hold = keep ?? !!ch?.keep;
  useEffect(() => {
    if (!ch) return setLines([]);
    let dead = false;
    import("@/cad/w28pohyb/chain-cmd").then((x) => !dead && setLines(x.chainLines({ ...doc, chains: [ch] })), (e) => quiet(e, "chain-row.load", null));
    return () => {
      dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ch, doc.components]);
  const no = (doc.mates ?? []).indexOf(m) + 1;
  const free = (kind === "auto" ? wheels(doc) : (doc.components ?? []).map((c, i) => ({ c, i })).filter(({ c }) => !(doc.chains ?? []).some((x) => x.links.includes(c.id)))).filter(({ c }) => c.id !== m.a.compId && c.id !== m.b.compId);
  const idl = idler ?? idle0?.comp ?? "";
  const out = (side ?? (idle0 ? (idle0.out ? "out" : "in") : "out")) === "out";
  const run = () => {
    // počet článků bere i vzorec (2*30); chybné zadání v poli zůstane a hláška řekne proč
    const n = count.trim() ? evalNumText(count, getNumScope(), { integer: true, min: 1 }) : null;
    setErr(n && !n.ok ? n.error : "");
    if (n && !n.ok) return;
    const k = free.find(({ c }) => c.id === idl);
    const nums = [val(0), val(1), length].map((t) => (t.trim() ? evalNumText(t, getNumScope(), { min: 1 }) : null));
    const bad = nums.find((x) => x && !x.ok);
    if (bad && !bad.ok) return setErr(bad.error);
    const v = nums.map((x) => (x?.ok ? x.value : null));
    const no2 = (id: string) => (doc.components ?? []).findIndex((c) => c.id === id) + 1;
    const own = (i: 0 | 1) => ` #${no2(i ? m.b.compId : m.a.compId)}${v[i] ? ` ${smooth ? "d" : "z"} ${v[i]}` : ""}`;
    const head = kind === "auto" ? `sestava řetěz vazba ${no}` : `sestava ${{ chain: "řetěz", toothed: "řemen", v: "řemen klínový", flat: "řemen plochý" }[kind]} ${prof.trim()} vazba ${no}${own(0)}${own(1)}`;
    const size = smooth ? `${n?.ok ? ` řemenů ${n.value}` : ch?.smooth ? ` řemenů ${ch.links.length}` : ""}${v[2] ? ` délka ${v[2]}` : ""}` : n?.ok ? ` článků ${n.value}` : "";
    onRun(`${ch && ((!k && idle0) || kind !== typed0) ? `sestava řetěz smazat ${doc.chains!.indexOf(ch) + 1}\n` : ""}${head}${k ? ` napínák #${k.i + 1} ${out ? "zvenku" : "zevnitř"}` : ""}${size}${hold && !smooth ? " držet fáze" : ""}`);
  };
  const btn = "rounded border border-[#cfd6de] bg-white px-1.5 py-[1px] hover:bg-[#f3f6f9]";
  const field = "min-w-0 rounded border border-[#cfd6de] bg-white px-1 py-0.5";
  return (
    <div className="mt-1 border-t border-[#e5e9ee] pt-1" data-chain-row={ch ? "on" : "off"}>
      {lines.map((l, i) => (
        <p key={i} data-chain-text className={cn("mb-0.5", /^[⚠✗]|^ {3}/.test(l) ? "text-[#912018]" : "text-[#4a5664]")}>
          {l.trim()}
        </p>
      ))}
      {err && <p data-chain-error data-vystraha="chyba" className="mb-0.5 text-[#912018]">{err}</p>}
      <span className="flex flex-wrap items-center gap-1.5">
        <label className="flex items-center gap-1" title={tr("Podle kol = kola z tabulky ozubení. Ostatní druhy vezmou i vlastní kolo: osu a průměr čtou z jeho válcových ploch.")}>
          <span className="text-[#6b7785]">{tr("Druh")}</span>
          <select data-chain-kind value={kind} onChange={(e) => { setKindSel(e.target.value as Kind); setProfile(null); setVals([null, null]); }} className={field}>
            <option value="auto">{tr("podle kol")}</option>
            <option value="chain">{tr("řetěz")}</option>
            <option value="toothed">{tr("ozubený řemen")}</option>
            <option value="v">{tr("klínový řemen")}</option>
            <option value="flat">{tr("plochý řemen")}</option>
          </select>
        </label>
        {kind !== "auto" && (
          <>
            <label className="flex items-center gap-1" title={kind === "flat" ? tr("Šířka × tloušťka řemene v mm") : tr("Označení řetězu nebo profil řemene")}>
              <span className="text-[#6b7785]">{kind === "flat" ? tr("Šířka × tloušťka") : tr("Profil")}</span>
              <input data-chain-profile value={prof} onChange={(e) => setProfile(e.target.value)} className={cn(field, "w-[58px]")} />
            </label>
            {([0, 1] as const).map((i) => (
              <label key={i} className="flex items-center gap-1" title={smooth ? tr("Průměr kola v mm (u klínového výpočtový). Prázdné pole = přečte se z tvaru kola.") : tr("Počet zubů kola. Prázdné pole = přečte se z tvaru kola.")}>
                <span className="text-[#6b7785]">{smooth ? (i ? "⌀ B" : "⌀ A") : i ? "z B" : "z A"}</span>
                <input data-chain-wheel={i ? "b" : "a"} inputMode="decimal" value={val(i)} placeholder={tr("z tvaru")} onChange={(e) => setVals(i ? [vals[0], e.target.value] : [e.target.value, vals[1]])} className={cn(field, "w-[52px]")} />
              </label>
            ))}
          </>
        )}
        {smooth && (
          <label className="flex items-center gap-1" title={tr("Prázdné pole = délka přesně podle dráhy. Zadaná délka řekne, o kolik posunout kolo.")}>
            <span className="text-[#6b7785]">{tr("Délka řemene")}</span>
            <input data-chain-length inputMode="decimal" value={length} placeholder={tr("podle dráhy")} onChange={(e) => setLength(e.target.value)} className={cn(field, "w-[64px]")} />
          </label>
        )}
        <label className="flex items-center gap-1" title={smooth ? tr("Kolik řemenů běží vedle sebe v drážkách řemenice") : tr("Prázdné pole = počet podle dráhy. Řetěz má vždy sudý počet článků.")}>
          <span className="text-[#6b7785]">{smooth ? tr("Řemenů") : belt ? tr("Zubů řemenu") : tr("Článků")}</span>
          <input data-chain-count inputMode="numeric" value={count} placeholder={ch && !(smooth && !ch.smooth) ? String(ch.links.length) : smooth ? "1" : tr("podle dráhy")} onChange={(e) => setCount(e.target.value)} onKeyDown={(e) => e.key === "Enter" && run()} className={cn(field, "w-[76px]")} />
        </label>
        {free.length > 0 && (
          <label className="flex min-w-0 items-center gap-1" title={tr("Další kolo na dráze, které řetěz nebo řemen napíná.")}>
            <span className="text-[#6b7785]">{tr("Napínák")}</span>
            <select data-chain-idler value={idl} onChange={(e) => setIdler(e.target.value)} className={cn(field, "max-w-[110px]")}>
              <option value="">{tr("žádný")}</option>
              {free.map(({ c, i }) => (
                <option key={c.id} value={c.id}>{`#${i + 1} ${c.name}`}</option>
              ))}
            </select>
            {idl && (
              <select data-chain-side value={out ? "out" : "in"} onChange={(e) => setSide(e.target.value)} className={field}>
                <option value="out">{tr("zvenku")}</option>
                <option value="in">{tr("zevnitř")}</option>
              </select>
            )}
          </label>
        )}
        <label className="flex items-center gap-1" title={tr("Zapnuto: kola zůstanou natočená, jak jsou (pero, časování). Vypnuto: pootočí se zuby do článků a výpis řekne o kolik.")}>
          <input type="checkbox" data-chain-keep checked={hold} onChange={(e) => setKeep(e.target.checked)} />
          <span className="text-[#6b7785]">{tr("Kola neotáčet")}</span>
        </label>
        <button type="button" data-chain-make={m.id} onClick={run} className={btn} title={tr("Rozmístí články po dráze kolem kol; při otáčení kol jdou s nimi i v pohybové studii.")}>
          {ch ? (smooth ? tr("Přepočítat řemen") : tr("Přepočítat články")) : belt ? tr("Řemen po dráze") : tr("Řetěz po dráze")}
        </button>
        {ch && (
          <button type="button" data-chain-remove={m.id} onClick={() => onRun(`sestava řetěz smazat ${doc.chains!.indexOf(ch) + 1}`)} className={btn}>
            {belt ? tr("Smazat řemen") : tr("Smazat řetěz")}
          </button>
        )}
      </span>
    </div>
  );
}
