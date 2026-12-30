/**
 * Balíky mikronávodů. Čeština je zdroj a výchozí jazyk – importuje se staticky. Angličtina a němčina se načítají až
 * v daném jazyce (dynamický import), aby nebyly v úvodním balíku aplikace.
 *
 * Balíky (soubory `<balík>.cs.ts`, `<balík>.en.ts`, `<balík>.de.ts`, každý `export default { … } satisfies Record<string, MicroTip>`):
 *   create      – karta Tvorba (vestavěné příkazy a jejich nabídky)
 *   edit        – karty Nástroje, Zobrazení, Data, rychlá lišta u výběru (`quick/…`) a obecné nabídky
 *   sketchdraw  – karta Skica, karta Sestava, karta Výkres a lišty pracovní plochy výkresu (`drawing-ws/…`)
 *   ext         – karty Plochy, Plech, Svařence a všechny prvky rozšíření (src/cad/ext/*.ts), ať jsou na kterékoli kartě
 * Které klíče musí každý balík obsahovat, říká `../tips-manifest.ts`.
 */
import type { MicroTip } from "../tips";
import create from "./create.cs";
import edit from "./edit.cs";
import ext from "./ext.cs";
import job from "./job.cs"; // vlna 26 (AU26-06)
import sketchdraw from "./sketchdraw.cs";
import tvary from "./tvary.cs"; // vlna 27 (TV27)

export const TIP_PACKAGES = ["create", "edit", "sketchdraw", "ext", "job", "tvary"] as const;
export type TipPackage = (typeof TIP_PACKAGES)[number];

export const CS_TIPS: Record<TipPackage, Record<string, MicroTip>> = { create, edit, sketchdraw, ext, job, tvary };

type Mod = Promise<{ default: Record<string, MicroTip> }>;
/** web: české balíky nejsou v úvodním stažení (VE28-11, scripts/rezy-startu.mjs – `CS_TIPS` je tam prázdné) */
const CS_LOADERS: Record<TipPackage, () => Mod> = {
  create: () => import("./create.cs"),
  edit: () => import("./edit.cs"),
  sketchdraw: () => import("./sketchdraw.cs"),
  ext: () => import("./ext.cs"),
  job: () => import("./job.cs"),
  tvary: () => import("./tvary.cs"),
};
const LOADERS: Record<"en" | "de", Record<TipPackage, () => Mod>> = {
  en: {
    create: () => import("./create.en"),
    edit: () => import("./edit.en"),
    sketchdraw: () => import("./sketchdraw.en"),
    ext: () => import("./ext.en"),
    job: () => import("./job.en"),
    tvary: () => import("./tvary.en"),
  },
  de: {
    create: () => import("./create.de"),
    edit: () => import("./edit.de"),
    sketchdraw: () => import("./sketchdraw.de"),
    ext: () => import("./ext.de"),
    job: () => import("./job.de"),
    tvary: () => import("./tvary.de"),
  },
};

/** Balík návodů v jazyce (čeština hned, ostatní dynamickým importem). */
export async function loadTipPackage(lang: "cs" | "en" | "de", p: TipPackage): Promise<Record<string, MicroTip>> {
  if (lang === "cs") return CS_TIPS[p] ?? (await CS_LOADERS[p]()).default;
  return (await LOADERS[lang][p]()).default;
}

/**
 * Balíky 2D výkresu (klíče `draft/<id>`, úplnost hlídá src/cad/draft/draft-tips.test.ts). Načítají se ve všech jazycích až
 * při prvním použití pásu 2D, nejsou v úvodním balíku aplikace.
 */
const DRAFT: Record<"cs" | "en" | "de", (() => Promise<{ default: Record<string, unknown> }>)[]> = {
  cs: [() => import("./draft-core.cs"), () => import("./draft-edit.cs"), () => import("./draft-annot.cs"), () => import("./draft-layout.cs"), () => import("./draft-io.cs"), () => import("./draft-domu.cs")],
  en: [() => import("./draft-core.en"), () => import("./draft-edit.en"), () => import("./draft-annot.en"), () => import("./draft-layout.en"), () => import("./draft-io.en"), () => import("./draft-domu.en")],
  de: [() => import("./draft-core.de"), () => import("./draft-edit.de"), () => import("./draft-annot.de"), () => import("./draft-layout.de"), () => import("./draft-io.de"), () => import("./draft-domu.de")],
};
export async function loadDraftTips(lang: "cs" | "en" | "de"): Promise<Record<string, MicroTip>> {
  const parts = await Promise.all(DRAFT[lang].map((f) => f()));
  return Object.assign({}, ...parts.map((m) => m.default)) as Record<string, MicroTip>;
}
