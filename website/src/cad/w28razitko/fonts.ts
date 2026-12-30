/** Písma vlastního razítka (vlna 28, RZ28-01): soubory v public/fonts, styl v DXF a DWG, rodina v náhledu. Bez volby = Roboto. */
import type { TitleFont } from "./layout";

export const TITLE_FONTS: Record<TitleFont, { regular: string; bold: string; style: string; css: string }> = {
  condensed: { regular: "RobotoCondensed-Regular.ttf", bold: "RobotoCondensed-Bold.ttf", style: "FIRMA_UZKE", css: "Roboto Condensed, Arial Narrow, sans-serif" },
  slab: { regular: "RobotoSlab-Regular.ttf", bold: "RobotoSlab-Bold.ttf", style: "FIRMA_PATKOVE", css: "Roboto Slab, Georgia, serif" },
  mono: { regular: "RobotoMono-Regular.ttf", bold: "RobotoMono-Bold.ttf", style: "FIRMA_STROJOVE", css: "Roboto Mono, Courier New, monospace" },
};
