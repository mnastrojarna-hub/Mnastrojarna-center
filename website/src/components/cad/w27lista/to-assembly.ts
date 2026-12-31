/**
 * Cesta dílu do sestavy (vlna 27, LI27-02 a LI27-03): kde člověk hledá novou sestavu a jak do ní dostane hotový díl.
 * Bez otevřené sestavy vznikne rovnou nová s tímto dílem; jinak se nabídne nová i každá otevřená. Vložený díl si pamatuje
 * otisk své karty, takže sestava pozdější změnu dílu nabídne převzít (R26-05).
 */
import { partComponent } from "@/cad/assembly";
import { copyOrigin } from "@/cad/asm-refresh";
import { groupKey } from "@/cad/asm-groups";
import { insertPosition } from "@/cad/w28klikani/at-origin";
import { tr } from "@/cad/i18n";
import type { AsmComponent, CadDoc, Vec3 } from "@/cad/types";
import type { CadIconName } from "../cad-icons";
import type { RMenuEntry } from "../ribbon";

type OpenTab = { id: string; kind: string; title: string; hist: { present: CadDoc } };

/** díl jako komponenta; první v sestavě stojí pevně v počátku, další se odloží vedle (o kolik, dá `beside`) */
export function componentFor(d: CadDoc, asm: CadDoc | null, beside = 0): AsmComponent {
  const first = !asm?.components?.length;
  const copy = structuredClone(d);
  return {
    ...partComponent(copy, { position: first ? [0, 0, 0] : insertPosition([beside, 0, 0]) }, { group: groupKey(tr("Díly")), number: d.props?.number, color: d.color ?? "#b9c2cc", ...(first ? { fixed: true } : {}) }),
    origin: copyOrigin(copy),
  };
}

/** nabídka „Vložit do sestavy“: nová sestava a všechny otevřené */
export function toAssemblyMenu(tabs: OpenTab[], put: (tabId: string | null) => void): RMenuEntry[] {
  const open = tabs.filter((t) => t.kind === "assembly" && t.hist.present.kind === "assembly");
  return [
    { id: "to-asm-new", label: tr("Nová sestava s tímto dílem"), icon: "asmFromPart", tone: "create", hint: tr("založí sestavu a díl do ní rovnou vloží"), onClick: () => put(null) },
    ...(open.length ? [{ divider: true as const, label: tr("Otevřené sestavy") }] : []),
    ...open.map((t) => ({ id: `to-asm-${t.id}`, label: tr("Do sestavy: {0}", t.hist.present.name || t.title), icon: "asmInsert" as CadIconName, tone: "file" as const, hint: tr("přidá díl vedle ostatních a sestavu otevře"), onClick: () => put(t.id) })),
  ];
}

/** co jde založit: tlačítko + u karet, telefon, nabídka Soubor */
export function newDocMenu(o: { part: () => void; asm: () => void; draft: () => void; open: () => void }): RMenuEntry[] {
  return [
    { id: "new", label: tr("Nový díl"), icon: "new", tone: "create", onClick: o.part },
    { id: "newasm", label: tr("Nová sestava"), icon: "asmNew", tone: "create", hint: tr("prázdná sestava: vložte do ní díly a spojte je vazbami"), onClick: o.asm },
    { id: "new2d", label: tr("Nový 2D výkres"), icon: "new2d", tone: "create", onClick: o.draft },
    { divider: true },
    { id: "open", label: tr("Otevřít / importovat…"), icon: "open", tone: "file", kbd: "Ctrl+O", onClick: o.open },
  ];
}

type View = { current: { bounds: () => { center: Vec3; radius: number }; fit: () => void } | null };
/** přizpůsobí pohled, jakmile je vložený díl ve scéně (velký díl se může ještě počítat; nejdéle ~15 s) */
export function fitWhenShown(vp: View, at: Vec3, tries: number) {
  setTimeout(() => {
    const b = vp.current?.bounds();
    const shown = !!b && Math.hypot(b.center[0] - at[0], b.center[1] - at[1], b.center[2] - at[2]) <= b.radius * 1.05;
    if (shown) vp.current?.fit();
    else if (tries < 60) fitWhenShown(vp, at, tries + 1);
  }, tries ? 250 : 600);
}
