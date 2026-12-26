/** UI26-02: celá sada ikon stylu B. */
import { B3D } from "./b-3d.mjs";
import { BASM } from "./b-asm.mjs";
import { B2D } from "./b-2d.mjs";
import { BLIB } from "./b-lib.mjs";
import { BPTS } from "./b-pts.mjs";
import { BSYS } from "./b-sys.mjs";
import { BOKNA } from "./b-okna.mjs";
export const SET = { ...B3D, ...BASM, ...B2D, ...BSYS, ...BPTS, ...BLIB, ...BOKNA };
const n = [B3D, BASM, B2D, BSYS, BPTS, BLIB, BOKNA].reduce((a, o) => a + Object.keys(o).length, 0);
if (n !== Object.keys(SET).length) throw new Error("dvě ikony se stejným jménem");
