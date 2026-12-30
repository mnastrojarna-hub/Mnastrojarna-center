/**
 * Vlna 25 kolo 9 (A21, stopa a21f): nálezy zadání mimo geometrii – materiál (brief-material.ts), tolerance na výkrese
 * (brief-tol.ts) a změny „X bude N“, jejichž starou hodnotu nejde určit (brief-set.ts). Volá `w25a21/brief-model.ts`.
 */
import type { DimRow } from "../dim-source";
import type { CadDoc } from "../types";
import type { BriefFacts } from "../w25a21/brief-facts";
import type { GeomFinding } from "../w25a21/brief-geom";
import { materialFindings } from "./brief-material";
import { tolFindings } from "./brief-tol";
import { generalFindings } from "./brief-general";
import { featFindings } from "../w25a21g/brief-feat";
import { recessFindings } from "../w25a21j/brief-recess";
import { missingDeclaredFindings } from "../w25int13/brief-missing";
import { fitText } from "../w25a21m/brief-m";
import { treatmentFindings } from "../w26vykres/treatment";
import { materialMissingFindings } from "../w25verd17/material-missing";

export function briefExtraFindings(briefs: readonly string[], doc: CadDoc, rows: readonly DimRow[], facts: BriefFacts): GeomFinding[] {
  return [...materialFindings(briefs, doc), ...treatmentFindings(briefs, doc), ...tolFindings(briefs.map(fitText) /* kolo 15 (a21m): třída tolerance u svého průměru */, doc, rows), ...generalFindings(briefs, doc), ...featFindings(briefs, doc, rows), ...recessFindings(briefs, doc), ...missingDeclaredFindings(briefs, rows) /* kolo 13 (int13): zadání říká, že rozměr chybí */, ...materialMissingFindings(briefs, doc) /* kolo 17 (verd, AG17-02): materiál dodá zákazník */, ...(facts.setQ ?? []).map((text) => ({ kind: "added" as const, text }))];
}
