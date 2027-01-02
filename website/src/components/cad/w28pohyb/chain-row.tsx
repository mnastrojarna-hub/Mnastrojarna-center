"use client";
/** KT28-18: u vazby Ozubení s řetězovými koly nebo řemenicemi – založí řetěz / řemen po dráze, ukáže počet článků a přebytek délky. */
import { useEffect, useState } from "react";
import { tr } from "@/cad/i18n";
import type { CadDoc, Mate } from "@/cad/types";
import { quiet } from "@/cad/w28hlaseni/quiet";
import { evalNumText } from "@/cad/w25gui18/num-expr";
import { getNumScope } from "@/cad/w25gui18/num-scope";
import { cn } from "@/lib/cn";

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
  const free = wheels(doc).filter(({ c }) => c.id !== m.a.compId && c.id !== m.b.compId);
  const idl = idler ?? idle0?.comp ?? "";
  const out = (side ?? (idle0 ? (idle0.out ? "out" : "in") : "out")) === "out";
  const run = () => {
    // počet článků bere i vzorec (2*30); chybné zadání v poli zůstane a hláška řekne proč
    const n = count.trim() ? evalNumText(count, getNumScope(), { integer: true, min: 1 }) : null;
    setErr(n && !n.ok ? n.error : "");
    if (n && !n.ok) return;
    const k = free.find(({ c }) => c.id === idl);
    onRun(`${ch && !k && idle0 ? `sestava řetěz smazat ${doc.chains!.indexOf(ch) + 1}\n` : ""}sestava řetěz vazba ${no}${k ? ` napínák #${k.i + 1} ${out ? "zvenku" : "zevnitř"}` : ""}${n?.ok ? ` článků ${n.value}` : ""}${hold ? " držet fáze" : ""}`);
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
        <label className="flex items-center gap-1" title={tr("Prázdné pole = počet podle dráhy. Řetěz má vždy sudý počet článků.")}>
          <span className="text-[#6b7785]">{belt ? tr("Zubů řemenu") : tr("Článků")}</span>
          <input data-chain-count inputMode="numeric" value={count} placeholder={ch ? String(ch.links.length) : tr("podle dráhy")} onChange={(e) => setCount(e.target.value)} onKeyDown={(e) => e.key === "Enter" && run()} className={cn(field, "w-[76px]")} />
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
          {ch ? tr("Přepočítat články") : belt ? tr("Řemen po dráze") : tr("Řetěz po dráze")}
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
