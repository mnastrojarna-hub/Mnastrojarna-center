/** Vlna 26 (UI26-09): obrázky úvodní obrazovky (vyrábí scripts/cad-start-thumbs.mjs, public/cad/start). */
export const START_ART = ["part", "asm", "drawing", "draft", "open", "gears", "library", "palette", "agent", "assist", "settings", "docs", "pdf", "live", "share", "recent", "keys", "mouse", "fx", "sheet"] as const;
export type StartArt = (typeof START_ART)[number] | `ex-${string}`;

/** adresa obrázku; tmavá sada má příponu -t (obrácený obrys, tlumené plochy) */
export const startArt = (name: StartArt, dark = false): string => `/cad/start/${name}${dark ? "-t" : ""}.webp`;
