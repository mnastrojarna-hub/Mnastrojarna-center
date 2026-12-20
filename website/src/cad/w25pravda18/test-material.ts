/**
 * Vlna 25 kolo 18 (pravda) – pomůcka testů: starší zkoušky předání psaly zadání bez materiálu a čekaly HOTOVO. Od kola 18
 * je materiál výrobního listu bez zdroje otevřený bod R23 (K POTVRZENÍ – ověření kola 17, N25). Testy, které ověřují JINOU
 * věc než zdroj materiálu, proto zadání materiál doplní (doslova do zadání + řádek `materiál S235` do modelu), aby zkoušely
 * dál to, co zkoušely. Zadání, které materiál uvádí (nebo říká, že chybí), zůstává beze změny.
 */
const HAS = /materi|werkstoff|jakost|grade|ocel|steel|stahl|nerez|hliník|alumin|S235|S355|C45|11[\s ]?523|1\.\d{4}|AW-|DC0/i;

export function withMaterial(lines: readonly string[], mat = "S235"): string[] {
  const i = lines.findIndex((l) => /^\s*(zadání|brief|auftrag)\s+"/i.test(l));
  if (i < 0 || HAS.test(lines[i]) || lines.some((l) => /^\s*(materiál|material|werkstoff)\s/i.test(l))) return [...lines];
  const out = [...lines];
  const en = /^\s*brief\s/i.test(lines[i]);
  const de = /^\s*auftrag\s/i.test(lines[i]);
  const word = en ? "Material" : de ? "Werkstoff" : "Materiál";
  // každé úplné zadání (i opakované „přepis zadání“) dostane týž materiál; řádek změny („Změna: …“) zůstává
  for (let k = i; k < out.length; k++) {
    if (!/^\s*(zadání|brief|auftrag)\s+"/i.test(out[k]) || HAS.test(out[k]) || /^\s*\S+\s+"\s*(změna|change|änderung)/i.test(out[k])) continue;
    out[k] = out[k].replace(/"\s*$/, (q) => ` ${word} ${mat}.${q.trim()}`);
  }
  // materiál modelu hned za prvním řádkem tělesa po zadání
  const j = out.findIndex((l, k) => k > i && !/^\s*(zadání|brief|auftrag|zakázka|job|přísně|#)/i.test(l) && l.trim());
  out.splice(j < 0 ? out.length : j + 1, 0, `materiál ${mat}`);
  return out;
}
