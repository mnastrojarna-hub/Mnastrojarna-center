/**
 * Moduly rozšíření jádra – každý soubor registruje své prvky přes registerExt().
 * Import tohoto souboru (build.ts, UI) zajistí registraci. Přidáváš-li modul, přidej řádek sem.
 */
import "./surface";
import "./surface-a";
import "./sheetmetal";
import "./advanced";
import "./weld";
import "./sheetmetal-form";
import "./springs";
import "./gears";
import "./derived";
import "../w27rozvin/ext";
import "../w27tvary/prims";
import "../w27tvary/bodies-ext";
import "../w28trubky/ext";
export * from "./registry";
