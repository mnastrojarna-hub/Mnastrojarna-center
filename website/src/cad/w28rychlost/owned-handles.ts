/**
 * Vlna 28 (VE28-10): odkazy na tvary jádra, které po sobě nikdo neuvolnil.
 *
 * Obal jádra (embind) uvolňuje po zániku objektu JS jen „chytré“ ukazatele. Odkaz na tvar (`TopoDS_Shape`, `TopoDS_Edge`…) vydaný
 * průchodem hran, převodem typu nebo stavitelem je samostatná kopie, a když ji kód (náš i replicad) výslovně nesmaže, zůstane v haldě
 * WASM napořád. Je malá, ale drží celý tvar i se sítí – mezivýsledky výkresu sestavy tak zabíraly stovky MB, v prohlížeči až do
 * zavření stránky. Tady se každý vydaný odkaz přihlásí k úklidu: zanikne-li obal JS bez `delete()`, smaže se i kopie v jádře.
 */
import { noteBug } from "../w28hlaseni/quiet";

type Handle = { delete(): void; isDeleted(): boolean };
type Fn = (this: unknown, ...a: unknown[]) => unknown;
type Proto = Record<string, Fn>;
type OC = Record<string, { prototype?: Proto } & Record<string, unknown>>;

const MOVES = ["Located", "Moved", "Oriented", "Reversed", "Complemented", "Composed", "EmptyCopied"];
const CASTS = ["Vertex", "Edge", "Wire", "Face", "Shell", "Solid", "Compound"];
const DONE = Symbol("mcadOwned");

/** jméno vnitřního stavu obalu (`$$`, v distribuci zkrácené) */
const stateKey = (h: object): string | undefined => Object.getOwnPropertyNames(h).find((k) => typeof (h as Record<string, { count?: unknown }>)[k]?.count === "object");

export function ownHandles(raw: unknown): void {
  const oc = raw as OC & { [DONE]?: boolean };
  const Shape = oc.TopoDS_Shape as unknown as { prototype: Proto; new (): object } | undefined;
  if (oc[DONE] || !Shape || typeof FinalizationRegistry !== "function") return;
  oc[DONE] = true;
  let key: string | undefined;
  /** stav odkazu drží registr bez samotného obalu; po zániku obalu se nad ním založí nový a smaže se */
  const lost = new FinalizationRegistry<{ proto: object; state: unknown }>(({ proto, state }) => {
    try {
      const h = Object.create(proto, { [key!]: { value: state, writable: true } }) as Handle;
      if (!h.isDeleted()) h.delete();
    } catch (bug0) {
      noteBug(bug0, "owned-handles.lost");
    }
  });
  const own = (x: unknown): unknown => {
    if (!(x instanceof Shape)) return x;
    key ??= stateKey(x);
    if (key) lost.register(x, { proto: Object.getPrototypeOf(x) as object, state: (x as Record<string, unknown>)[key] });
    return x;
  };
  const wrap = (o: Record<string, unknown> | undefined, name: string) => {
    const f = o && Object.prototype.hasOwnProperty.call(o, name) ? o[name] : undefined;
    if (typeof f !== "function") return;
    const g = function (this: unknown, ...a: unknown[]) {
      return own((f as Fn).apply(this, a));
    };
    // přetížené metody si svou tabulku (`overloadTable`) hledají na metodě třídy
    o![name] = Object.assign(g, f);
  };
  wrap(oc.TopExp_Explorer?.prototype, "Current");
  for (const m of MOVES) wrap(Shape.prototype, m);
  for (const m of CASTS) wrap(oc.TopoDS, m);
  for (const name of ["BRepBuilderAPI_MakeShape", "ShapeFix_Solid", "ShapeUpgrade_UnifySameDomain"]) wrap(oc[name]?.prototype, "Shape");
}
