"use client";
/** Operace prvku rozšíření s nástrojovým tělesem – Přidat / Odebrat / Průnik / Nové těleso stejně jako u vysunutí a kvádru. */
import { bodiesAt, isNewBodyMode, nextBodyName } from "@/cad/bodies";
import { tr } from "@/cad/i18n";
import type { CadDoc, Feature } from "@/cad/types";
import { Field, Seg } from "../props";

type ExtF = Extract<Feature, { type: "ext" }>;
export function ModeField({ f, doc, onChange, setFeature }: { f: ExtF; doc: CadDoc; onChange: (p: Record<string, unknown>) => void; setFeature?: (p: Record<string, unknown>) => void }) {
  const i = doc.features.findIndex((x) => x.id === f.id);
  const bs = bodiesAt(doc, i >= 0 ? i : doc.features.length);
  const makesNew = bs.started && isNewBodyMode(f) && !!f.body && !bs.names.includes(f.body);
  const mode = String(f.data?.mode ?? "add");
  const put = (v: string) => {
    if (v === "newbody") setFeature?.({ body: nextBodyName(bs.names), data: { ...f.data, mode: "new" } });
    else setFeature?.({ body: makesNew ? undefined : f.body, data: { ...f.data, mode: v } });
  };
  return (
    <>
      <Seg
        label={tr("Operace")}
        value={makesNew ? "newbody" : mode === "new" ? "add" : mode}
        options={[{ v: "add", l: tr("Přidat") }, { v: "cut", l: tr("Odebrat") }, { v: "intersect", l: tr("Průnik") }, ...(bs.started && setFeature ? [{ v: "newbody", l: tr("Nové těleso") }] : [])]}
        onChange={(v) => (setFeature ? put(v) : onChange({ mode: v }))}
      />
      {makesNew && (
        <Field label={tr("Název nového tělesa")}>
          <input className="w-full rounded-lg border border-ink-700/12 px-2.5 py-1.5 text-[13px] outline-none focus:border-brand" aria-label={tr("Název nového tělesa")} value={f.body ?? ""} onChange={(e) => setFeature?.({ body: e.target.value || nextBodyName(bs.names) })} />
        </Field>
      )}
    </>
  );
}
