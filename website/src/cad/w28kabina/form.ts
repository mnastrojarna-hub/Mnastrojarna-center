/** Vlna 28, LT28-11 – začátek letu z polí okna jako zadání příkazu `kabina`. */
import { formLine, ownPlane, say, START } from "../w28let/form";

export type Begin = { plane: "sample" | "light"; from: "air" | "runway" | "approach" | "text"; h: string; speed: string; high: string; wind: string; windFrom: string; hydro: boolean; lost: "" | "A" | "B" | "AB"; lostT: string; fail: string; failT: string; text: string };
export const begin = (phone: boolean): Begin => ({ plane: "sample", from: "air", h: "3000", speed: "150", high: "300", wind: "", windFrom: "270", hydro: !phone, lost: "", lostT: "60", fail: "", failT: "60", text: "" });
export const typical = (p: Begin["plane"]): Pick<Begin, "h" | "speed" | "high"> => (p === "light" ? { h: "1000", speed: "55", high: "150" } : { h: "3000", speed: "150", high: "300" });
export function setupText(b: Begin): string {
  const light = b.plane === "light";
  const line = formLine({
    ...START(), own: light, ...(light ? { plane: ownPlane() } : {}), kind: b.from === "runway" ? "takeoff" : b.from === "approach" ? "landing" : "fly",
    h: b.h, speed: b.from === "air" ? b.speed : "", flaps: b.from === "runway" ? "15" : b.from === "approach" ? "30" : "", fuel: !light && b.from === "approach" ? "10" : "",
    wind: b.wind, from: b.windFrom, rig: b.hydro ? "signal" : "", damper: b.hydro && b.from === "air", lost: b.hydro ? b.lost : "", lostT: b.lostT, fail: b.fail, failT: b.failT,
  });
  // malé letadlo klapky nemá
  const parts = line.slice(say("let").length + 1).split("; ").filter((p) => !light || !p.startsWith(`${say("flaps")} `));
  return parts.map((p) => (p === say("landing") ? `${p} ${b.high.trim() || "300"} m` : p)).join("; ");
}
