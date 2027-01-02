/**
 * AU28-15: co výpočet vůbec neposuzuje. Předpoklady říkají, za čeho číslo platí; tady je výčet jevů, na které se člověk i agent musí
 * zeptat jinde, aby „vyhovuje“ nebral jako posudek celé konstrukce.
 */
import { tr } from "../i18n";
import type { CalcId } from "./specs";

type Item = [code: string, text: string];
const SOLID = (): Item[] => [["fatigue", tr("únava")], ["buckling", tr("vzpěr a zborcení tenkých stěn")], ["contact", tr("dotyk a vůle mezi díly")], ["preload", tr("předpětí šroubů")], ["dynamic", tr("rázy a proměnné zatížení")]];
const FLUID = (): Item[] => [["pipe-strength", tr("pevnost trubek a spojů")], ["noise", tr("hluk a kmitání")]];
const MACHINE = (): Item[] => [["blade-strength", tr("pevnost a kmitání lopatek")], ["surge", tr("nestabilní chod a rozběh")]];
const FLIGHT = (): Item[] => [["structure", tr("pevnost draku")], ["flutter", tr("třepetání")], ["icing", tr("námraza")]];
const BELT = (): Item[] => [["shaft", tr("pevnost a průhyb hřídele")], ["bearings", tr("životnost ložisek")], ["belt-life", tr("životnost řemene")]];

/** nový výpočet bez výčtu neprojde překladem */
const OPEN: Record<CalcId, () => Item[]> = {
  "strength.static": SOLID,
  "strength.modes": () => [["response", tr("velikost výchylky při buzení")], ["damping", tr("tlumení")]],
  "strength.fatigue": () => [["crack", tr("šíření trhliny")], ["corrosion", tr("koroze a otěr")], ["spectrum", tr("střídání různě velkých zatížení")]],
  "heat.stress": SOLID,
  heat: () => [["aging", tr("stárnutí materiálu teplem")], ["contact-resistance", tr("přechod tepla mezi díly")]],
  couple: () => [["fatigue", tr("únava")], ["flutter", tr("rozkmitání prouděním")], ["buckling", tr("vzpěr a zborcení tenkých stěn")]],
  tunnel: () => [["strength", tr("pevnost dílu")], ["noise", tr("hluk a kmitání")]],
  channel: () => [["cavitation", tr("kavitace")], ["strength", tr("pevnost dílu")]],
  "flow.pipe": FLUID,
  "flow.cylinder": () => [["rod-buckling", tr("vzpěr pístnice")], ["shock", tr("tlakový ráz")], ["seal-life", tr("životnost těsnění")]],
  "belt.v": BELT,
  "belt.timing": () => [["tooth-jump", tr("přeskočení zubu při rozběhu")], ...BELT()],
  "hydro.cylinder": FLUID,
  "hydro.servo": FLUID,
  "hydro.acc": () => [["vessel", tr("pevnost a revize tlakové nádoby")]],
  "hydro.surge": () => [["supports", tr("namáhání držáků potrubí")]],
  "hydro.steps": FLUID,
  "pneu.cylinder": () => [["rod-buckling", tr("vzpěr pístnice")], ["seal-life", tr("životnost těsnění")]],
  "pneu.design": () => [["side-load", tr("boční zatížení pístnice")], ["seal-life", tr("životnost těsnění")]],
  "pneu.tank": () => [["vessel", tr("pevnost a revize tlakové nádoby")]],
  "pneu.steps": () => [["safety", tr("bezpečnost stroje při výpadku vzduchu")]],
  circuit: () => [["emc", tr("rušení")], ["heating", tr("oteplení součástek")], ["protection", tr("ochrana před úrazem")]],
  "circuit.parts": () => [["emc", tr("rušení")], ["heating", tr("oteplení součástek")], ["protection", tr("ochrana před úrazem")]],
  "circuit.protect": () => [["selectivity", tr("součinnost jističů")], ["protection", tr("ochrana před úrazem")]],
  "circuit.async": () => [["heating", tr("oteplení motoru")]],
  system: () => [["part-strength", tr("pevnost dílů")], ["wear", tr("opotřebení")]],
  "flight.trim": FLIGHT,
  "flight.time": FLIGHT,
  "flight.ground": FLIGHT,
  "flight.takeoff": FLIGHT,
  "flight.landing": FLIGHT,
  cockpit: FLIGHT,
  "turbo.propeller": MACHINE,
  "turbo.fan": MACHINE,
  "turbo.axial-compressor": MACHINE,
  "turbo.centrifugal-compressor": MACHINE,
  "turbo.axial-turbine": MACHINE,
  "turbo.centrifugal-pump": () => [["blade-strength", tr("pevnost a kmitání lopatek")], ["seal-life", tr("životnost těsnění")]],
  "turbo.turbofan": MACHINE,
  airframe: () => [["structure", tr("pevnost draku")]],
  wingload: () => [["flutter", tr("třepetání")], ["holes", tr("otvory, spoje a zavěšení podvozku")], ["fatigue", tr("únava")]],
  "wingload.life": () => [["crack", tr("šíření trhliny")], ["corrosion", tr("koroze a otěr")]],
  aero: () => [["stall", tr("odtržení proudu")], ["structure", tr("pevnost draku")]],
  "print.support": () => [["warping", tr("zkroucení při chladnutí")]],
  "print.mass": () => [["warping", tr("zkroucení při chladnutí")], ["part-strength", tr("pevnost dílů")]],
};
export const openItems = (id: CalcId): Item[] => OPEN[id]();
