/** UI moduly rozšíření – import zajistí registraci formulářů, akcí a ikon. Přidáváš-li modul, přidej řádek sem. */
import "./surface-ui";
import "./surface-a-ui";
import "./sheetmetal-ui";
import "./advanced-ui";
import "./weld-ui";
import "./sheetmetal-form-ui";
import "../springs/register";
import "./gears-ui";
import "./derived-ui";
import "../w27rozvin/shape-form";
import "../w27tvary/shape-form";
import "../w27tvary/body-forms";
import { BENT } from "@/cad/w28trubky/spec";
import { lazyPanel } from "../lazy-panel";
import { registerExtUi } from "./registry";

// okno trubky počítá s materiály (odpružení) – stáhne se až v klidu po startu
registerExtUi(BENT, { Form: lazyPanel("tube-form", () => import("../w28trubky/tube-form").then((m) => m.TubeForm)) });
export * from "./registry";
export { EXTRA_ICONS, registerIcon } from "./icons";
