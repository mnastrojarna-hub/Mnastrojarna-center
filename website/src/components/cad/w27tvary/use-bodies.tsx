"use client";
/** TV27-02 až 05: jediné místo, kde se z tlačítek, nabídek a seznamu těles stane krok v historii. cad-app dodá jen svoje funkce. */
import { useEffect, useMemo, useRef, useState } from "react";
import { bodiesAt } from "@/cad/bodies";
import { internBlobs } from "@/cad/blobs";
import { partOfSource } from "@/cad/assembly";
import { stripModelRev } from "@/cad/engine/project-json";
import { noteShapes } from "@/cad/w28rychlost/file-shapes";
import { offerUnsent } from "../w28hlaseni/unsent-card";
import { IMPORT_ACCEPT, prepareImport } from "@/cad/formats/import";
import { tr } from "@/cad/i18n";
import { uid, type BuildResult, type CadDoc, type Feature } from "@/cad/types";
import { bodyFeature, whyTwo, type BodyAct } from "@/cad/w27tvary/actions";
import { insertFeature, insertOf, insertState, insertWhy, isInsert, refreshInserts, type InsertFrom } from "@/cad/w27tvary/insert";
import { cn } from "@/lib/cn";
import { CadIcon } from "../cad-icons";
import { reportGuiAction } from "../gui-action-report-browser";
import type { RGroup, RItem, RMenuEntry } from "../ribbon";
import type { SelItem } from "../selection";
import type { OpenTab } from "../w25shdx17/insert-open-part";
import { ownExt } from "@/cad/w28jmeno/old-name";
import { bodyBox, bodyOfPick } from "./body-mesh";
import { setBodyActs } from "./store";
import { toggleBody, useHiddenBodies } from "./view";
import { readProjectText } from "@/cad/w28rychlost/pack-file";

type Host = {
  doc: CadDoc;
  isAsm: boolean;
  active: Feature | null;
  result: BuildResult | null;
  tabs: OpenTab[];
  tabId: string;
  flash: (t: string) => void;
  /** přidat prvek a otevřít jeho okno */
  add: (f: Feature, o: { gizmo?: "translate" | "rotate"; keep?: boolean; next?: CadDoc }) => void;
  commit: (d: CadDoc) => void;
  library: () => void;
  /** celý model do okna */
  fit: () => void;
};

const partTab = (t: OpenTab, name: string) => t.kind === "part" && t.hist.present.kind !== "assembly" && t.hist.present.name === name;

export function useBodies(h: Host) {
  const live = useRef(h);
  live.current = h;
  const hidden = useHiddenBodies();
  const names = useMemo(() => bodiesAt(h.doc), [h.doc]);
  const many = names.names.length > 1;
  const partOf = (name: string): CadDoc | null => live.current.tabs.find((t) => t.id !== live.current.tabId && partTab(t, name))?.hist.present ?? null;

  // vložený díl leží vedle – po přepočtu ukázat celý model
  const toFit = useRef(false);
  useEffect(() => {
    if (!toFit.current) return;
    toFit.current = false;
    const t = setTimeout(() => live.current.fit(), 150);
    return () => clearTimeout(t);
  }, [h.result]);
  const run = (a: BodyAct, name?: string) => {
    const { doc, isAsm, result, flash, add, active } = live.current;
    if (isAsm) return flash(tr("V sestavě se prvky nepřidávají – otevřete díl (pravé tlačítko → Upravit díl)."));
    const at = name ?? doc.activeBody ?? names.active;
    const b = result?.bodies?.find((x) => x.name === at);
    const box = result?.mesh && b ? bodyBox(result.mesh, b) : null;
    const r = bodyFeature(doc, a, name, box ? box[1][0] - box[0][0] : undefined);
    if ("why" in r) return flash(r.why);
    toFit.current = a === "copy" || a === "pattern";
    add(r.f, { gizmo: r.gizmo, keep: !!active && isInsert(active) });
  };
  const insertDoc = (src: CadDoc, from: InsertFrom) => {
    const { doc, flash, add } = live.current;
    const why = insertWhy(doc, src);
    if (why) return flash(why);
    try {
      const bb = live.current.result?.metrics?.bbox; // vedle toho, co už v dílu je – ať je vidět a jde na něj kliknout
      add(insertFeature(doc, src, from, bb && names.started ? { place: { position: [Math.ceil(bb[1][0] + 25), 0, 0] } } : {}), { keep: true });
      toFit.current = true;
      flash(tr("„{0}“ je v dílu jako samostatné těleso. Posadíte ho tlačítkem Umístit k.", src.name));
    } catch (e) {
      reportGuiAction({ action: "import", phase: "vysledek" });
      flash((e as Error).message);
    }
  };
  const insertFile = async (file: File) => {
    const { flash } = live.current;
    const ext = ownExt(file.name.split(".").pop()?.toLowerCase() ?? "");
    try {
      if (ext === "mcad" || ext === "json") {
        let d: CadDoc;
        try {
          const raw = JSON.parse(await readProjectText(file)) as CadDoc;
          offerUnsent(raw);
          noteShapes(raw);
          d = internBlobs(stripModelRev(raw));
          if (d.app !== "mnastrojarna-cad") throw new Error();
        } catch {
          return flash(tr("Soubor není platný projekt Mnástrojárna CAD."));
        }
        if (d.kind === "draft") return flash(tr("„{0}“ je 2D výkres – jako těleso se vkládá 3D díl.", d.name));
        return insertDoc(d, "file");
      }
      flash(tr("Načítám {0}…", file.name));
      const r = await prepareImport(file);
      if (r.kind === "body") return insertDoc(partOfSource({ kind: "file", fileName: r.fileName, format: r.format, data: r.data }), "file");
      if (r.kind === "assembly") return flash(tr("„{0}“ je sestava – jako těleso se vkládá jeden díl.", file.name));
      if (r.kind === "unsupported") return flash(r.message);
      flash(tr("„{0}“ obsahuje jen 2D kresbu – jako těleso se vkládá 3D díl.", file.name));
    } catch (e) {
      reportGuiAction({ action: "import", format: file.name, phase: "nacteni" });
      flash((e as Error).message);
    }
  };
  const fromFile = () => {
    const i = document.createElement("input");
    i.type = "file";
    i.accept = `.mcad,.mncad,.json,${IMPORT_ACCEPT}`;
    i.className = "hidden";
    i.setAttribute("data-insert-body-input", "");
    i.onchange = () => {
      const f = i.files?.[0];
      i.remove();
      if (f) void insertFile(f);
    };
    i.oncancel = () => i.remove();
    document.body.appendChild(i);
    i.click();
  };

  useEffect(() => {
    setBodyActs({ run: (a, n) => runRef.current(a, n), partOf });
    return () => setBodyActs({ run: () => undefined, partOf: () => null });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- funkce čtou živý stav přes ref
  }, []);
  const runRef = useRef(run);
  runRef.current = run;

  const insertMenu = (): RMenuEntry[] => {
    const parts = h.tabs.filter((t) => t.id !== h.tabId && t.kind === "part" && t.hist.present.kind !== "assembly" && t.hist.present.features?.length);
    return [
      { divider: true, label: tr("Otevřené díly") },
      ...(parts.length
        ? parts.map((t): RItem => ({ id: `body-open-${t.id}`, label: t.hist.present.name || t.title, icon: "insertOpen", tone: "file", hint: tr("vloží díl jako těleso; když ho pak změníte, nabídne se aktualizace"), onClick: () => insertDoc(t.hist.present, "tab") }))
        : [{ id: "body-open-none", label: tr("Žádný jiný díl není otevřený"), icon: "insertOpen", disabled: true } as RItem]),
      { divider: true },
      { id: "body-file", label: tr("Ze souboru (.mcad, STEP, IGES, STL)…"), icon: "import", tone: "file", onClick: fromFile },
      { id: "body-library", label: tr("Šroub, čep a další normálie…"), icon: "library", tone: "pattern", onClick: h.library },
    ];
  };
  const has = names.started;
  const why1 = tr("Model je zatím prázdný – nejdřív vytvořte nebo vložte těleso.");
  const one = { disabled: !has, why: why1 };
  const two = { disabled: !many, why: has ? whyTwo() : why1 };
  const groups: RGroup[] = [
    { label: tr("Vložit"), big: 1, items: [{ id: "body.insert", label: tr("Vložit díl"), icon: "body-insert", tone: "create", menu: insertMenu(), disabled: h.isAsm, hint: tr("jiný díl, soubor nebo šroub z knihovny jako další těleso v tomto dílu") }] },
    {
      label: tr("Umístit"),
      big: 2,
      items: [
        { id: "body.place", label: tr("Umístit k"), icon: "body-place", tone: "pattern", ...two, onClick: () => run("place"), hint: tr("posadí těleso plochou na plochu nebo do osy – drží i po změně rozměru") },
        { id: "body.move", label: tr("Přesunout / otočit"), icon: "transform", tone: "pattern", ...one, onClick: () => run("move"), hint: tr("táhnutím šipek nebo oblouků, nebo číslem") },
      ],
    },
    {
      label: tr("Spojit a odečíst"),
      big: 3,
      items: [
        { id: "body.add", label: tr("Sloučit"), icon: "body-add", tone: "create", ...two, onClick: () => run("add"), hint: tr("ze dvou těles jedno") },
        { id: "body.cut", label: tr("Odečíst"), icon: "body-cut", tone: "cut", ...two, onClick: () => run("cut"), hint: tr("jedno těleso vyřízne svůj tvar do druhého") },
        { id: "body.intersect", label: tr("Průnik"), icon: "body-common", tone: "pattern", ...two, onClick: () => run("intersect"), hint: tr("zůstane jen společná část") },
      ],
    },
    {
      label: tr("Další kusy"),
      big: 3,
      items: [
        { id: "body.copy", label: tr("Kopie tělesa"), icon: "copyBody", tone: "pattern", ...one, onClick: () => run("copy"), hint: tr("další samostatné těleso") },
        { id: "body.pattern", label: tr("Pole tělesa"), icon: "body-pattern", tone: "pattern", ...one, onClick: () => run("pattern"), hint: tr("celé těleso několikrát v řadě nebo dokola") },
        { id: "body.mirror", label: tr("Zrcadlit těleso"), icon: "mirror", tone: "pattern", ...one, onClick: () => run("mirror"), hint: tr("zrcadlový obraz celého tělesa") },
      ],
    },
    {
      label: tr("Upravit těleso"),
      big: 0,
      items: [
        { id: "body.scale", label: tr("Měřítko"), icon: "body-scale", tone: "feature", ...one, onClick: () => run("scale"), hint: tr("zvětší nebo zmenší těleso") },
        { id: "body.delete", label: tr("Smazat těleso"), icon: "body-delete", tone: "cut", ...two, onClick: () => run("drop"), hint: tr("odstraní jedno těleso, ostatní zůstanou") },
      ],
    },
  ];

  /** nabídka hotového tělesa – pravé tlačítko, seznam těles, řádek u kurzoru */
  const menuFor = (name: string): RItem[] => {
    const it = (a: BodyAct, id: string, label: string, icon: string, tone: RItem["tone"]): RItem => ({ id, label, icon, tone, onClick: () => run(a, name) });
    return [
      ...(many ? [it("place", "b-place", tr("Umístit k"), "body-place", "pattern")] : []),
      it("move", "b-move", tr("Přesunout"), "transform", "pattern"),
      it("rotate", "b-rot", tr("Otočit"), "transform", "pattern"),
      it("copy", "b-copy", tr("Kopie"), "copyBody", "pattern"),
      it("pattern", "b-pat", tr("Pole"), "body-pattern", "pattern"),
      it("mirror", "b-mir", tr("Zrcadlit"), "mirror", "pattern"),
      ...(many ? [it("add", "b-add", tr("Sloučit"), "body-add", "create"), it("cut", "b-cut", tr("Odečíst"), "body-cut", "cut")] : []),
      it("scale", "b-scale", tr("Měřítko"), "body-scale", "feature"),
      ...(many ? [it("drop", "b-del", tr("Smazat"), "body-delete", "cut")] : []),
    ];
  };
  const listMenu = (name: string): RMenuEntry[] => [
    { divider: true, label: name },
    { id: "b-act", label: tr("Pracovat s tímto tělesem"), icon: "cube", tone: "create", disabled: name === names.active && !h.doc.activeBody, onClick: () => live.current.commit({ ...live.current.doc, activeBody: name }) },
    { id: "b-eye", label: hidden.has(name) ? tr("Zobrazit těleso") : tr("Skrýt těleso"), icon: hidden.has(name) ? "showComp" : "hideComp", onClick: () => toggleBody(name) },
    { divider: true },
    ...menuFor(name),
  ];
  const nameOf = (it: SelItem | null) => (h.isAsm ? null : bodyOfPick(h.result?.bodies, it as never) ?? (it && it.kind !== "feature" && it.kind !== "component" && has ? names.active : null));

  // ---------- vložený díl se v otevřené kartě změnil ----------
  const stale = useMemo(() => h.doc.features.flatMap((f) => (isInsert(f) && insertState(f, partOf) === "stale" ? [f] : [])), [h.doc, h.tabId, h.tabs.length]); // eslint-disable-line react-hooks/exhaustive-deps -- zdroj se mění jen v jiné kartě
  const refresh = () => {
    const r = refreshInserts(live.current.doc, partOf);
    live.current.commit(r.doc);
    live.current.flash(tr("Aktualizováno: {0}. Zpět (Ctrl+Z) vrátí původní.", r.done.join(", ")));
  };
  /** pole vybraného prvku: vedle sebe s roztečí podle velikosti celého dílu */
  const featurePattern = (f: Feature) => add2({ id: uid(), name: tr("Pole {0}", live.current.doc.features.filter((x) => x.type === "pattern").length + 1), type: "pattern", featureId: f.id, featureIds: [f.id], kind: "linear", count: 3, spacing: 20, direction: [1, 0, 0], ...(f.body ? { body: f.body } : {}) } as Feature);
  const add2 = (f: Feature) => live.current.add(f, {});
  return { run, insertDoc, featurePattern, groups, menuFor, listMenu, nameOf, stale: stale.map((f) => insertOf(f).title), refresh, many };
}

/** řádek „co s tělesem“ pod rychlou nabídkou u kurzoru */
export function BodyRow({ name, items, onClose }: { name: string; items: RItem[]; onClose: () => void }) {
  return (
    <div data-body-row={name} className="w-full border-t border-[#e1e6ec] pt-1">
      <div className="px-1.5 pb-0.5 text-[11px] text-[#5b6776]">
        {tr("Celé těleso")} <b className="text-[#1f2933]">{name}</b>
      </div>
      <div className="flex flex-wrap gap-0.5 max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:[&>button]:shrink-0">
        {items.map((it) => (
          <button
            key={it.id}
            type="button"
            data-body-act={it.id}
            onClick={() => {
              onClose();
              it.onClick?.();
            }}
            className="flex w-[62px] flex-col items-center gap-0.5 rounded-md px-0.5 py-1 text-[11px] leading-tight hover:bg-[#e3e9f0]"
          >
            <CadIcon name={it.icon} tone={it.tone} className="h-7 w-7" />
            {it.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** upozornění: zdroj vloženého dílu se změnil – nikdy se neaktualizuje samo */
export function StaleInserts({ names, onRefresh }: { names: string[]; onRefresh: () => void }) {
  const key = names.join("|");
  const [off, setOff] = useState("");
  if (!names.length || off === key) return null;
  return (
    <div role="status" data-insert-stale className="absolute left-1/2 top-16 z-20 flex max-w-[calc(100%-16px)] -translate-x-1/2 flex-wrap items-center gap-2 rounded-lg border border-[#f0c36d] bg-[#fff8e6] px-3 py-2 text-[12.5px] text-[#5c3d00] shadow-lg">
      <span>{names.length > 1 ? tr("Vložené díly {0} se od vložení změnily.", names.map((n) => `„${n}“`).join(", ")) : tr("Vložený díl „{0}“ se od vložení změnil.", names[0])}</span>
      <button type="button" className={cn("min-h-8 rounded bg-brand px-3 font-semibold text-white hover:bg-brand-600")} onClick={onRefresh}>
        {tr("Aktualizovat")}
      </button>
      <button type="button" className="min-h-8 rounded px-2 underline" onClick={() => setOff(key)}>
        {tr("Nechat, jak je")}
      </button>
    </div>
  );
}
