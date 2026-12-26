"use client";
/** TV27-02 až 05: formuláře práce s tělesy – Vložený díl, Umístit k, Sloučit / Odečíst / Průnik, Smazat těleso. */
import { useContext, useEffect, useRef, useState } from "react";
import { bodiesAt } from "@/cad/bodies";
import { tr } from "@/cad/i18n";
import { refLabel, type Ref } from "@/cad/refs";
import type { CadDoc, Feature, Vec3 } from "@/cad/types";
import { DROP, PLACE } from "@/cad/w27tvary/bodies-ext";
import { INSERT, insertOf, insertState, insertStateText, refreshInsert } from "@/cad/w27tvary/insert";
import type { PlaceData, PlacePair } from "@/cad/w27tvary/place";
import { cn } from "@/lib/cn";
import { CadIcon } from "../cad-icons";
import { registerExtUi, type ExtFormProps } from "../ext/registry";
import { Check, Field, Info, Num, selectCls, Vec } from "../props";
import { RefPickContext } from "../ref-field";
import { bodyActs } from "./store";
import { STAY, TOOL } from "./view";

type CombineF = Extract<Feature, { type: "combine" }>;
const before = (doc: CadDoc, f: Feature) => {
  const i = doc.features.findIndex((x) => x.id === f.id);
  return bodiesAt(doc, i < 0 ? doc.features.length : i);
};
const btn = "min-h-9 rounded border border-[#cfd6de] bg-white px-3 text-[12.5px] font-medium text-[#1f2933] hover:bg-[#f3f6f9] disabled:opacity-45";

/** těleso, kterému patří kliknutá plocha nebo hrana */
const bodyOfRef = (r: Ref, active: string) => (r as { body?: string }).body ?? active;

/** klik na těleso v modelu */
function useBodyPick() {
  const ctx = useContext(RefPickContext);
  const id = useRef(`tb${Math.round(Math.random() * 1e9)}`).current;
  return { ctx, start: (key: string, label: string, done: (r: Ref) => void, want: "face" | "any" = "face") => ctx?.request({ id: `${id}:${key}`, want, label, onPick: done }), on: (key: string) => ctx?.target?.id === `${id}:${key}`, stop: () => ctx?.request(null) };
}

// ---------- vložený díl ----------
function InsertForm({ f, doc, onChange }: ExtFormProps) {
  const d = insertOf(f);
  if (!d.doc) return <Info>{tr("Díl se vkládá z karty Tělesa tlačítkem Vložit díl.")}</Info>;
  const st = insertState(f, bodyActs().partOf);
  const place = d.place ?? { position: [0, 0, 0], rotation: [0, 0, 0] };
  const two = before(doc, f).started;
  return (
    <div className="space-y-3" data-insert-form>
      <p className="text-[13px]">
        {tr("Díl")} <b>{d.title}</b> {tr("je v tomto dílu jako těleso")} <b>{f.body}</b>
      </p>
      <p data-insert-state={st} className={cn("rounded border px-2 py-1.5 text-[12px] leading-snug", st === "stale" ? "border-[#f0c36d] bg-[#fff8e6] text-[#7a5200]" : st === "current" ? "border-[#b7e0c2] bg-[#effaf2] text-[#1f6b35]" : "border-[#d5dbe2] bg-[#f6f8fa] text-[#5b6776]")}>
        {insertStateText(f, st)}
      </p>
      {st === "stale" && (
        <button type="button" data-insert-refresh className="w-full rounded bg-brand py-2 text-[13px] font-semibold text-white hover:bg-brand-600" onClick={() => onChange(refreshInsert(f, bodyActs().partOf(d.title)!).data)}>
          {tr("Aktualizovat podle otevřeného dílu")}
        </button>
      )}
      {two && (
        <button type="button" data-insert-place className="flex w-full items-center justify-center gap-2 rounded border-2 border-brand bg-brand/5 py-2 text-[13px] font-semibold text-brand hover:bg-brand/10" onClick={() => bodyActs().run("place", f.body)}>
          <CadIcon name="body-place" tone="pattern" className="h-6 w-6" />
          {tr("Posadit na místo (Umístit k…)")}
        </button>
      )}
      <Vec label={tr("Posun X, Y, Z")} value={place.position} onChange={((position: Vec3) => onChange({ place: { ...place, position } })) as (v: never) => void} />
      <Vec label={tr("Otočení kolem X, Y, Z")} length={false} value={place.rotation} onChange={((rotation: Vec3) => onChange({ place: { ...place, rotation } })) as (v: never) => void} />
    </div>
  );
}

// ---------- umístit k ----------
function PlaceForm({ f, doc, onChange }: ExtFormProps) {
  const d = f.data as unknown as PlaceData;
  const pairs = d.pairs?.length ? d.pairs : [{ a: null, b: null }];
  const bs = before(doc, f);
  const pick = useBodyPick();
  const [err, setErr] = useState<string | null>(null);
  const latest = useRef({ pairs, body: d.body });
  latest.current = { pairs, body: d.body };
  const put = (i: number, p: Partial<PlacePair>, body?: string) => {
    const next = latest.current.pairs.map((x, k) => (k === i ? { ...x, ...p } : x));
    latest.current = { pairs: next, body: body ?? latest.current.body };
    onChange({ pairs: next, ...(body !== undefined ? { body } : {}) });
  };
  const ask = (i: number, side: "a" | "b") => {
    setErr(null);
    pick.start(
      `${i}${side}`,
      side === "a" ? tr("1. Klikněte na plochu nebo osu dílu, který se má posunout") : tr("2. Klikněte, kam má přijít – plocha nebo osa na jiném tělese"),
      (r) => {
        if (r.kind !== "face" && r.kind !== "edge") return setErr(tr("Tady je potřeba plocha nebo hrana – klikněte na stěnu, do díry, na čep nebo na hranu."));
        const name = bodyOfRef(r, bs.active);
        const ref = { ...r, body: name, at: undefined } as Ref;
        const cur = latest.current;
        if (side === "a") {
          const other = cur.pairs[i].b;
          const clash = i > 0 && name !== cur.body;
          if (clash) return setErr(tr("Další dvojice patří témuž tělesu „{0}“ – klikněte na něj.", cur.body));
          const drop = other && bodyOfRef(other, bs.active) === name;
          put(i, { a: ref, ...(drop ? { b: null } : {}) }, name);
          if (!other || drop) return ask(i, "b");
        } else {
          if (name === cur.body) return setErr(tr("To je totéž těleso „{0}“ – klikněte na jiné těleso, ke kterému se má posadit.", name));
          put(i, { b: ref });
        }
        pick.stop();
      },
      "any",
    );
  };
  // nový prvek: rovnou se vybírá, bez dalšího klikání
  const started = useRef(false);
  useEffect(() => {
    if (started.current || bs.names.length < 2) return;
    // až po otevření okna – hlavní okno při změně prvku rozběhnutý výběr ruší
    const t = setTimeout(() => {
      started.current = true;
      if (!pairs[0].a) ask(0, "a");
      else if (!pairs[0].b) ask(0, "b");
    }, 60);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- jen při otevření
  }, []);
  if (bs.names.length < 2) return <Info>{tr("Díl má zatím jedno těleso. Druhé přidá Vložit díl, nebo tvar s operací Nové těleso.")}</Info>;
  const slot = (i: number, side: "a" | "b") => {
    const r = pairs[i][side];
    const on = pick.on(`${i}${side}`);
    return (
      <button type="button" data-place-pick={`${i}${side}`} aria-pressed={on} onClick={() => (on ? pick.stop() : ask(i, side))} className={cn("flex min-h-11 w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[13px]", on ? "border-brand bg-brand/5 ring-2 ring-brand/25" : r ? "border-[#cfd6de] bg-white" : "border-dashed border-[#9aa6b2] bg-white")}>
        <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ background: side === "a" ? TOOL : "#9aa6b2" }} />
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] text-[#5b6776]">{side === "a" ? tr("Co se posune") : tr("Kam se posadí")}</span>
          <span className="block truncate font-medium">{on ? tr("klikněte v modelu…") : r ? `${bodyOfRef(r, bs.active)} · ${refLabel(r)}` : tr("vybrat")}</span>
        </span>
      </button>
    );
  };
  const set = !!pairs[0].a && !!pairs[0].b;
  return (
    <div className="space-y-3" data-place-form>
      {!set && <p className="rounded bg-[#eef4fb] px-2.5 py-2 text-[12.5px] leading-snug text-[#1f3b57]">{tr("Dvě kliknutí: nejdřív plocha nebo osa dílu, který se posune, potom místo, kam přijde. Rovná plocha dosedne na plochu, čep nebo díra se srovná do osy.")}</p>}
      {err && (
        <p role="alert" data-place-error className="rounded border border-[#f0c36d] bg-[#fff8e6] px-2.5 py-1.5 text-[12.5px] text-[#7a5200]">
          {err}
        </p>
      )}
      {pairs.map((p, i) => (
        <div key={i} className={cn("space-y-2", i > 0 && "border-t border-[#e1e6ec] pt-3")} data-place-pair={i}>
          {i > 0 && (
            <div className="flex items-center justify-between text-[12px] font-medium text-[#5b6776]">
              {tr("Dvojice {0}", i + 1)}
              <button type="button" className="min-h-8 px-2 text-[12px] text-brand" onClick={() => (pick.stop(), onChange({ pairs: pairs.filter((_, k) => k !== i) }))}>
                {tr("Zrušit dvojici")}
              </button>
            </div>
          )}
          {slot(i, "a")}
          {slot(i, "b")}
          {p.a && p.b && (
            <>
              <button type="button" data-place-flip aria-pressed={!!p.flip} onClick={() => put(i, { flip: !p.flip })} className={cn(btn, "w-full", p.flip && "border-brand bg-brand/10 text-brand")}>
                {tr("Otočit na druhou stranu")}
              </button>
              <Num label={tr("Odsazení (mezera, u osy posun po ose)")} value={p.offset ?? 0} onChange={(offset) => put(i, { offset })} />
            </>
          )}
        </div>
      ))}
      {set && (
        <>
          <Num label={tr("Natočit kolem osy")} suffix="°" value={d.turn ?? 0} bind={`${f.id}:data.turn`} onChange={(turn) => onChange({ turn })} />
          {pairs.length < 3 && pairs.every((p) => p.a && p.b) && (
            <button
              type="button"
              data-place-more
              className={cn(btn, "w-full")}
              onClick={() => {
                const next = [...pairs, { a: null, b: null }];
                latest.current = { ...latest.current, pairs: next };
                onChange({ pairs: next });
                ask(next.length - 1, "a");
              }}
            >
              {tr("Přidat další dvojici (např. ještě dosednutí na plochu)")}
            </button>
          )}
        </>
      )}
    </div>
  );
}

// ---------- sloučit / odečíst / průnik ----------
const OPS: { v: CombineF["op"]; icon: string; l: () => string; what: () => string }[] = [
  { v: "add", icon: "body-add", l: () => tr("Sloučit"), what: () => tr("z obou těles bude jedno") },
  { v: "cut", icon: "body-cut", l: () => tr("Odečíst"), what: () => tr("nástroj vyřízne svůj tvar") },
  { v: "intersect", icon: "body-common", l: () => tr("Průnik"), what: () => tr("zůstane jen společná část") },
];
export function CombineForm({ f, doc, set }: { f: CombineF; doc: CadDoc; set: (p: Partial<CombineF>) => void }) {
  const bs = before(doc, f);
  const pick = useBodyPick();
  const target = f.target || bs.active;
  const tool = f.tool && f.tool !== target && bs.names.includes(f.tool) ? f.tool : "";
  const ask = (side: "target" | "tool") =>
    pick.start(side, side === "target" ? tr("Klikněte na těleso, které zůstane") : tr("Klikněte na těleso, které je nástroj"), (r) => {
      const name = bodyOfRef(r, bs.active);
      const other = side === "target" ? tool : target;
      set({ [side]: name, ...(name === other ? { [side === "target" ? "tool" : "target"]: side === "target" ? target : tool } : {}) });
      pick.stop();
    });
  if (bs.names.length < 2) return <Info>{tr("Díl má zatím jedno těleso. Druhé přidá Vložit díl, nebo tvar s operací Nové těleso.")}</Info>;
  const row = (side: "target" | "tool", color: string, title: string, value: string) => (
    <div className="flex items-stretch gap-1.5 rounded-lg border-2 bg-white p-1.5" style={{ borderColor: color }} data-combine-slot={side}>
      <span className="w-2 shrink-0 rounded" style={{ background: color }} />
      <label className="min-w-0 flex-1">
        <span className="block text-[11.5px] font-semibold" style={{ color }}>{title}</span>
        <select className={selectCls} aria-label={side === "target" ? tr("Cílové těleso") : tr("Nástrojové těleso")} value={value} onChange={(e) => set({ [side]: e.target.value, ...(e.target.value === (side === "target" ? tool : target) ? { [side === "target" ? "tool" : "target"]: value } : {}) })}>
          {!value && <option value="">{tr("— vyberte těleso —")}</option>}
          {bs.names.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <button type="button" data-combine-pick={side} aria-pressed={pick.on(side)} onClick={() => (pick.on(side) ? pick.stop() : ask(side))} className={cn(btn, "shrink-0 self-end px-2", pick.on(side) && "border-brand bg-brand/10 text-brand")}>
        {pick.on(side) ? tr("klikněte…") : tr("V modelu")}
      </button>
    </div>
  );
  return (
    <div className="space-y-3" data-combine-form>
      <div className="grid grid-cols-3 gap-1.5" role="group" aria-label={tr("Operace")}>
        {OPS.map((o) => (
          <button key={o.v} type="button" data-combine-op={o.v} aria-pressed={f.op === o.v} onClick={() => set({ op: o.v })} className={cn("flex min-h-[92px] flex-col items-center gap-0.5 rounded-lg border-2 px-1 py-2 text-center", f.op === o.v ? "border-brand bg-brand/5" : "border-[#d5dbe2] bg-white hover:bg-[#f6f8fa]")}>
            <CadIcon name={o.icon} tone="pattern" className="h-10 w-10" />
            <span className="text-[13px] font-semibold">{o.l()}</span>
            <span className="text-[10.5px] leading-tight text-[#5b6776]">{o.what()}</span>
          </button>
        ))}
      </div>
      {row("target", STAY, tr("Zůstane"), target)}
      {row("tool", TOOL, tr("Nástroj"), tool)}
      <button type="button" data-combine-swap disabled={!tool} onClick={() => set({ target: tool, tool: target })} className={cn(btn, "w-full")}>
        {tr("Prohodit zelené a oranžové")}
      </button>
      {f.op === "cut" && <Num label={tr("Vůle na každou stranu")} value={f.clearance ?? 0} min={0} step={0.05} bind={`${f.id}:clearance`} hint={tr("0 = přesně podle nástroje")} onChange={(v) => set({ clearance: v > 0 ? v : undefined })} />}
      <Check label={tr("Nástroj v dílu ponechat jako samostatné těleso")} value={f.keepTool} onChange={(keepTool) => set({ keepTool })} />
    </div>
  );
}

// ---------- smazat těleso ----------
function DropForm({ f, doc, onChange, setFeature }: ExtFormProps) {
  const bs = before(doc, f);
  const name = String(f.data?.body ?? "");
  if (bs.names.length < 2) return <Info>{tr("Díl má jediné těleso – smažte prvky v historii, ze kterých vzniklo.")}</Info>;
  return (
    <Field label={tr("Které těleso smazat")}>
      <select
        className={selectCls}
        aria-label={tr("Které těleso smazat")}
        value={name}
        onChange={(e) => {
          onChange({ body: e.target.value });
          setFeature?.({ body: e.target.value === bs.active ? bs.names.find((n) => n !== e.target.value) : undefined });
        }}
      >
        {bs.names.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
    </Field>
  );
}

registerExtUi(INSERT, { Form: InsertForm });
registerExtUi(PLACE, { Form: PlaceForm });
registerExtUi(DROP, { Form: DropForm });
