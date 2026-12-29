/** Další tlačítka 2D výkresu (DD27-11) na kartách Kreslení, Úpravy, Hladiny, Poznámky, Bloky a Výstup; pohled doplňuje kartu Výkres. */
import { tr } from "@/cad/i18n";
import { textFields } from "@/cad/draft/w27vykres2d/cmd-pick";
import { draftPrefs, setDraftPrefs } from "@/cad/draft/ui-state";
import type { CadIconName } from "../../cad-icons";
import type { RItem } from "../../ribbon";
import type { DraftUiApi, DraftUiExt } from "../ui-ext";

/** id tlačítka → [popisek, ikona, příkaz, zadání předem] – totéž id má tip (help/tips/draft-domu) a řádek návodu (test) */
export const MORE: Record<string, [() => string, CadIconName, string, string[]?]> = {
  zoomPrev: [() => tr("Předchozí pohled"), "zoomPrev", "ZOOM", ["zpět"]],
  hole2d: [() => tr("Díra"), "hole2d", "HOLE"],
  holeCircle2d: [() => tr("Díry na kružnici"), "holeCircle2d", "HOLECIRCLE"],
  holeGrid2d: [() => tr("Díry v mřížce"), "holeGrid2d", "HOLEGRID"],
  slot2d: [() => tr("Drážka"), "slot2d", "SLOT"],
  tangent2d: [() => tr("Tečna"), "tangent2d", "TANLINE"],
  perp2d: [() => tr("Kolmice"), "perp2d", "PERPLINE"],
  breakLine: [() => tr("Čára přerušení"), "breakLine", "BREAKLINE"],
  donut2d: [() => tr("Plný kroužek"), "donut2d", "DONUT"],
  wipeout: [() => tr("Zakrýt místo"), "wipeout", "WIPEOUT"],
  photo2d: [() => tr("Podložit fotku"), "photo2d", "IMAGEATTACH"],
  copy2d: [() => tr("Kopírovat"), "copy2d", "COPYCLIP"],
  paste2d: [() => tr("Vložit"), "paste2d", "PASTECLIP"],
  cut2d: [() => tr("Vyjmout"), "cut2d", "CUTCLIP"],
  similar2d: [() => tr("Vybrat podobné"), "similar2d", "SELECTSIMILAR"],
  selBy: [() => tr("Vybrat podle míry"), "selBy", "SELECTBY"],
  invertSel: [() => tr("Obrátit výběr"), "invertSel", "SELECTINVERT"],
  count2d: [() => tr("Spočítat"), "count2d", "COUNT"],
  group2d: [() => tr("Seskupit"), "group2d", "GROUP"],
  ungroup2d: [() => tr("Zrušit skupinu"), "ungroup2d", "UNGROUP"],
  layIso: [() => tr("Nechat jen vrstvu"), "layerOff", "LAYISO"],
  layUniso: [() => tr("Vrstvy zpět"), "layerOn", "LAYUNISO"],
  layMove: [() => tr("Na jinou vrstvu"), "layMove", "LAYMOVE"],
  layMerge: [() => tr("Sloučit vrstvu"), "layMerge", "LAYMERGE"],
  layDel: [() => tr("Smazat vrstvu"), "trash", "LAYDEL"],
  qdim: [() => tr("Okótovat vše"), "qdim", "QDIM"],
  dimTol: [() => tr("Tolerance kóty"), "dimTol", "DIMTOL"],
  dimSpace: [() => tr("Srovnat kóty"), "dimSpace", "DIMSPACE"],
  table2d: [() => tr("Tabulka"), "table2d", "TABLE"],
  balloon2d: [() => tr("Pozice"), "balloon2d", "BALLOON"],
  bom2d: [() => tr("Kusovník"), "bom2d", "BOM"],
  weld2d: [() => tr("Svar"), "weld2d", "WELD"],
  find2d: [() => tr("Najít a nahradit"), "find2d", "FIND"],
  textScale: [() => tr("Výška textů"), "textScale", "TEXTSCALE"],
  stdPart: [() => tr("Díl z normy"), "stdPart", "STDPART"],
  mass2d: [() => tr("Hmotnost plechu"), "mass2d", "PLATEMASS"],
  dline2d: [() => tr("Dvojitá čára"), "dline2d", "DLINE"],
  dimBreak: [() => tr("Přerušit kótu"), "dimBreak", "DIMBREAK"],
  views2d: [() => tr("Uložené pohledy"), "views2d", "VIEW"],
  layStates: [() => tr("Stavy vrstev"), "layStates", "LAYERSTATE"],
  xref2d: [() => tr("Připojené výkresy"), "xref2d", "XREF"],
  pdfLines: [() => tr("PDF jako čáry"), "pdfLines", "PDFIMPORT"],
  ctb2d: [() => tr("Tabulka tisku"), "ctb2d", "PLOTTABLE"],
  compare2d: [() => tr("Porovnat výkresy"), "compare2d", "COMPARE"],
};

export const moreUi: DraftUiExt = {
  id: "more",
  ribbon: (api: DraftUiApi) => {
    const b = (id: string): RItem => {
      const [label, icon, cmd, pre] = MORE[id];
      return { id, label: label(), icon, onClick: id === "dimTol" ? () => api.openWin?.("dimtol") : id === "table2d" ? () => api.openWin?.("table") : pre ? () => void api.run(`${cmd} ${pre.join(" ")}`) : () => api.command(cmd) };
    };
    const g = (label: string, ids: string[], big = 0) => ({ label, items: ids.map(b), ...(big ? { big } : {}) });
    const dark = draftPrefs().dark;
    return {
      home: [{ label: "", items: [b("zoomPrev"), b("views2d"), { id: "bgToggle", label: dark ? tr("Světlé pozadí") : tr("Tmavé pozadí"), icon: "bgToggle", onClick: () => void setDraftPrefs({ dark: !dark }) }] }],
      draw: [g(tr("Díry a drážky"), ["hole2d", "slot2d", "holeCircle2d", "holeGrid2d"], 2), g(tr("Pomocné"), ["tangent2d", "perp2d", "dline2d", "breakLine", "donut2d", "wipeout", "photo2d"])],
      modify: [g(tr("Schránka"), ["copy2d", "paste2d", "cut2d"], 2), g(tr("Výběr"), ["similar2d", "selBy", "invertSel", "count2d", "group2d", "ungroup2d"], 1)],
      layers: [g(tr("Vrstva prvku"), ["layIso", "layUniso", "layMove", "layMerge", "layDel", "layStates"], 3)],
      annotate: [g(tr("Kóty najednou"), ["qdim", "dimTol", "dimSpace", "dimBreak"], 2), g(tr("Tabulky a značky"), ["table2d", "balloon2d", "bom2d", "weld2d"], 2), g(tr("Texty najednou"), ["find2d", "textScale"])],
      blocks: [g(tr("Knihovna"), ["stdPart", "xref2d"], 2)],
      output: [g(tr("Kontrola"), ["compare2d", "mass2d"], 2), g(tr("PDF a tisk"), ["pdfLines", "ctb2d"], 1)],
    };
  },
  context: (api) => {
    const n = api.session.sel.length;
    const it = (id: string, kbd?: string) => ({ id: `ctx-${id}`, label: MORE[id][0](), icon: MORE[id][1], ...(kbd ? { kbd } : {}), onClick: () => api.command(MORE[id][2]) });
    if (!n) return [{ divider: true as const }, it("paste2d", "Ctrl+V")];
    const e = n === 1 ? api.model.entities.find((x) => x.id === api.session.sel[0]) : undefined;
    return [
      { divider: true as const },
      it("cut2d", "Ctrl+X"),
      it("copy2d", "Ctrl+C"),
      it("paste2d", "Ctrl+V"),
      it("similar2d"),
      it("layMove"),
      ...(e?.type === "dimension" ? [{ ...it("dimTol"), onClick: () => api.openWin?.("dimtol", undefined, e.id) }] : []),
      ...(e && textFields(e).length ? [it("find2d")] : []),
      ...(n > 1 ? [it("group2d")] : e?.grp ? [it("ungroup2d")] : []),
    ];
  },
  dblclick: (api, id) => {
    const e = api.model.entities.find((x) => x.id === id);
    if (e?.type === "dimension") {
      api.openWin?.("dimtol", undefined, id);
      return !!api.openWin;
    }
    if (e?.type !== "insert" || !api.model.blocks?.find((b) => b.name === e.block)?.table) return false;
    api.openWin?.("table", undefined, id);
    return true;
  },
};
