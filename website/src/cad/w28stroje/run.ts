/** Vlna 28, SI28-08 – příkaz `stroj …` od zadání po závěr; totéž volá konzole, CLI i okno. */
import type { TurboCmd } from "./parse";
import type { Report } from "./report";
import { runFan, runProp } from "./run-blade";
import { runEngine } from "./run-engine";
import { runAxial, runPump, runRadial, runTurbine } from "./run-stage";

export function runTurbo(c: TurboCmd): Report {
  switch (c.k) {
    case "prop": return runProp(c, c.goals);
    case "fan": return runFan(c, c.goals);
    case "axial": return runAxial(c.in, c.goals);
    case "radial": return runRadial(c.in, c.goals);
    case "turbine": return runTurbine(c.in, c.goals);
    case "pump": return runPump(c.in, c.water, c.npsh, c.goals);
    case "engine": return runEngine(c, c.goals);
  }
}
