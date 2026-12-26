/** Vlna 27 – obrázky tvarů v průvodci: jednoduchý tvar s písmeny rozměrů, která jsou i u polí formuláře (D1, H…). */
import type { ReactNode } from "react";
import type { ShapeId } from "@/cad/w27rozvin/spec";

const B = "#b9cde0"; // plášť
const T = "#7f97ae"; // vnitřek
const L = { fill: "none", stroke: "#26303b", strokeWidth: 1.4, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
const body = (d: string) => <path d={d} {...L} fill={B} />;
const ell = (cx: number, cy: number, rx: number, ry: number, rot = 0, fill = T) => <ellipse cx={cx} cy={cy} rx={rx} ry={ry} transform={rot ? `rotate(${rot} ${cx} ${cy})` : undefined} {...L} fill={fill} />;
const line = (d: string) => <path d={d} {...L} strokeWidth={1} />;

const PICS: Record<ShapeId, ReactNode> = {
  valec: <>{body("M14 24V47A18 5.5 0 0 0 50 47V10Z")}{ell(32, 17, 19.6, 5.5, -21)}</>,
  kuzel: <>{body("M21 10L10 46A22 6 0 0 0 54 46L43 10Z")}{ell(32, 10, 11, 3.4)}</>,
  trychtyr: <>{body("M8 12L27 34V50A5 1.8 0 0 0 37 50V34L56 12Z")}{ell(32, 12, 24, 6)}{line("M27 34A5 1.8 0 0 0 37 34")}</>,
  vystredny: <>{body("M35 10L8 46A20 5.5 0 0 0 48 46L55 10Z")}{ell(45, 10, 10, 3.2)}</>,
  ctverec: <>{body("M20 12L6 42L28 52L58 44L44 12Z")}{line("M28 52L22 15M28 52L36 16M58 44L42 14M6 42L20 13")}{ell(32, 12, 12, 4)}</>,
  prechod: <>{body("M20 14L6 38L26 52L58 42L46 10Z")}{line("M26 52L30 20")}<path d="M20 14L36 8L46 10L30 20Z" {...L} fill={T} /></>,
  koleno: <>{body("M8 50V34L14 18L28 9L46 6V24L36 26L28 32L26 38V50Z")}{line("M8 34L26 38M14 18L28 32M28 9L36 26")}{ell(17, 50, 9, 3)}{ell(46, 15, 3, 9)}</>,
  odbocka: <>{body("M6 30V50H54V30Z")}{body("M22 6V30Q32 42 42 30V6Z")}{ell(32, 6, 10, 3)}{ell(54, 40, 3.5, 10)}</>,
  kalhoty: <>{body("M16 48L8 12A9 3 0 0 0 26 12L32 26L38 12A9 3 0 0 0 56 12L48 48A16 4.500 0 0 1 16 48Z")}{ell(17, 11, 9, 3)}{ell(47, 11, 9, 3)}</>,
  koule: <>{ell(32, 28, 22, 22, 0, B)}{line("M32 6V50M32 6C18 16 18 40 32 50M32 6C46 16 46 40 32 50M32 6C6 14 6 42 32 50M32 6C58 14 58 42 32 50")}</>,
  vaza: <>{body("M25 7C25 14 23 15 17 24C11 34 18 44 24 50A8 2 0 0 0 40 50C46 44 53 34 47 24C41 15 39 14 39 7Z")}{ell(32, 7, 7, 2.2)}{line("M17 24A15 3 0 0 0 47 24M15 35A17 3 0 0 0 49 35")}</>,
};
export const ShapePic = ({ s, className }: { s: ShapeId; className?: string }) => (
  <svg viewBox="0 0 64 56" className={className} aria-hidden="true">
    {PICS[s]}
  </svg>
);
