"use client";
/**
 * Vlna 26, AU26-06 (B-14): díry na roztečné kružnici jedním zadáním – průměr kružnice, počet a první úhel, nebo výčet úhlů.
 * Sestaví jeden řádek `díra … polárně …` (cad/w26menu/panel-cmd.ts `boltCircleCmd`) a pustí ho enginem: vznikne jeden prvek
 * Díra, polohy spočítá engine ze zadaného průměru, takže výkres kótuje přesně zadanou kružnici.
 */
import { useState } from "react";
import { tr } from "@/cad/i18n";
import { boltAngles, boltCircleCmd, parseAngles, readResult, type BoltCircle } from "@/cad/w26menu/panel-cmd";
import { UI } from "@/cad/w26menu/gui-advice-job";
import { evalNumText } from "@/cad/w25gui18/num-expr";
import { getNumScope } from "@/cad/w25gui18/num-scope";
import { formulaCommitProps } from "../w25gui18/num-field";
import { reportGuiError } from "../gui-error-report";
import { Btn, Modal } from "../ui";
import { setBoltOpen } from "./store";

const FIELD = "w-full rounded border border-[#cfd6de] bg-white px-2 py-1.5 outline-none focus:border-brand";
/** číslo nebo vzorec („15-5“, proměnná dílu) – stejně jako ostatní číselná pole CADu */
const n = (s: string) => {
  const r = evalNumText(s, getNumScope());
  return r.ok ? r.value : NaN;
};

export function BoltCircleDialog({ run, axis = "Z" }: { run: (text: string) => Promise<string>; /** hlavní osa dílu – předvyplní osu děr (MO28-02) */ axis?: "Z" | "X" | "Y" }) {
  const [f, setF] = useState({ d: "9", thread: "", pitch: "", count: "6", start: "0", angles: "", through: true, depth: "10", axis: axis as "Z" | "X" | "Y", minus: false, head: "none" as "none" | "cb" | "cs", hd: "15", hh: "8,5" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string[]>([]);
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const field = (k: "d" | "thread" | "pitch" | "count" | "start" | "angles" | "depth" | "hd" | "hh", label: string, ph?: string) => (
    <label className="block">
      {label}
      <input data-bolt={k} value={f[k]} placeholder={ph} inputMode={k === "thread" || k === "angles" ? "text" : "decimal"} onChange={(e) => set({ [k]: e.target.value })} {...(k === "thread" || k === "angles" ? {} : formulaCommitProps(f[k], (t) => set({ [k]: t })))} className={FIELD} />
    </label>
  );
  const angles = parseAngles(f.angles, getNumScope());
  const spec: BoltCircle = {
    d: n(f.d),
    pitch: n(f.pitch),
    count: n(f.count),
    start: n(f.start) || 0,
    ...(angles?.length ? { angles } : {}),
    depth: f.through ? "through" : n(f.depth),
    axis: f.axis,
    ...(f.minus ? { fromMinus: true } : {}),
    ...(f.thread.trim() ? { thread: f.thread.trim() } : {}),
    ...(f.head === "cb" ? { head: { kind: "cb" as const, d: n(f.hd), depth: n(f.hh) } } : f.head === "cs" ? { head: { kind: "cs" as const, d: n(f.hd) } } : {}),
  };
  const missing = !(spec.pitch > 0)
    ? tr("Zadejte průměr roztečné kružnice.")
    : !spec.thread && !(spec.d > 0)
      ? tr("Zadejte průměr díry nebo závit.")
      : angles === null
        ? tr("Úhly zapište jako čísla oddělená středníkem, např. 0; 45; 180.")
        : !angles.length && !(Number.isInteger(spec.count) && spec.count >= 1 && spec.count <= 360)
          ? tr("Počet děr je celé číslo od 1 do 360.")
          : !f.through && !((spec.depth as number) > 0)
            ? tr("Zadejte hloubku díry.")
            : f.head !== "none" && !(n(f.hd) > 0 && (f.head === "cs" || n(f.hh) > 0))
              ? tr("Zadejte rozměry zahloubení.")
              : null;
  const go = async () => {
    setBusy(true);
    setErr([]);
    try {
      const r = readResult(await run(boltCircleCmd(spec)), "");
      const bad = r.lines.filter((x) => x.level === "error" || x.level === "warn").map((x) => x.text);
      if (!bad.length) return setBoltOpen(false);
      setErr(bad);
    } catch (e) {
      reportGuiError("model.bolt-circle", e);
      setErr([e instanceof Error ? e.message : String(e)]);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={UI.holeCircle()}
      icon="patternCircular"
      tone="cut"
      onClose={() => setBoltOpen(false)}
      width="max-w-md"
      footer={
        <>
          <Btn onClick={() => setBoltOpen(false)}>{tr("Zrušit")}</Btn>
          <span data-bolt-ok>
            <Btn primary disabled={busy || !!missing} onClick={() => void go()}>
              {busy ? tr("Vrtám…") : missing ? tr("Vytvořit díry") : tr("Vytvořit díry ({0})", boltAngles(spec).length)}
            </Btn>
          </span>
        </>
      }
    >
      <div data-bolt-dialog className="grid grid-cols-2 gap-2.5 text-[12.5px]">
        {field("pitch", tr("Ø roztečné kružnice"), "216")}
        {field("count", tr("Počet děr"))}
        {field("start", tr("Úhel první díry [°]"))}
        {field("angles", tr("nebo vlastní úhly [°]"), "0; 45; 180")}
        {field("d", tr("Ø díry"))}
        {field("thread", tr("nebo závit"), "M8")}
        <label className="block">
          {tr("Hloubka")}
          <select data-bolt="through" value={f.through ? "1" : "0"} onChange={(e) => set({ through: e.target.value === "1" })} className={FIELD}>
            <option value="1">{tr("skrz")}</option>
            <option value="0">{tr("zadaná")}</option>
          </select>
        </label>
        {f.through ? <span /> : field("depth", tr("Hloubka díry"))}
        <label className="block">
          {tr("Zahloubení")}
          <select data-bolt="head" value={f.head} onChange={(e) => set({ head: e.target.value as typeof f.head })} className={FIELD}>
            <option value="none">{tr("Bez")}</option>
            <option value="cb">{tr("Válc. zahl.")}</option>
            <option value="cs">{tr("Kuž. zahl.")}</option>
          </select>
        </label>
        <label className="block">
          {tr("Osa děr")}
          <select data-bolt="axis" value={f.axis} onChange={(e) => set({ axis: e.target.value as typeof f.axis })} className={FIELD}>
            {(["Z", "X", "Y"] as const).map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </label>
        <label className="block">
          {tr("Vrtat od konce")}
          <select data-bolt="side" value={f.minus ? "-" : "+"} onChange={(e) => set({ minus: e.target.value === "-" })} className={FIELD}>
            <option value="+">+{f.axis}</option>
            <option value="-">−{f.axis}</option>
          </select>
        </label>
        {f.head === "none" && <span />}
        {f.head !== "none" && field("hd", tr("Ø zahloubení"))}
        {f.head === "cb" && field("hh", tr("Hl. zahloubení"))}
        <p className="col-span-2 text-[11.5px] leading-snug text-[#6b7785]">{tr("Střed kružnice leží na ose dílu {0}, úhel se měří od osy {1} k ose {2}. Díry začínají na povrchu tělesa na zvoleném konci.", f.axis, f.axis === "X" ? "Y" : "X", f.axis === "Z" ? "Y" : "Z")}</p>
        {missing && <p data-bolt-missing className="col-span-2 text-[11.5px] text-amber-800">{missing}</p>}
        {err.map((e, i) => (
          <p key={i} data-bolt-error className="col-span-2 rounded border border-brand/30 bg-brand/10 px-2 py-1.5 text-brand-600">
            {e}
          </p>
        ))}
      </div>
    </Modal>
  );
}
