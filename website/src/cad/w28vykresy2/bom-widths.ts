/**
 * Šířky sloupců kusovníku podle obsahu (vlna 28, MO28-69): když se název nebo číslo nevejde, vezme si místo ze sloupců,
 * které ho mají nazbyt (typicky prázdný „Rozměr / kat. č.“). Součet zůstává stejný a kusovník, kde se vše vejde, se nemění.
 */

/** @param widths dnešní šířky @param need šířka, kterou sloupec potřebuje @param min nejmenší šířka, na kterou smí klesnout */
export function fitColumns(widths: readonly number[], need: readonly number[], min: readonly number[]): number[] {
  const lack = widths.map((w, i) => Math.max(0, need[i] - w));
  const spare = widths.map((w, i) => (lack[i] > 0 ? 0 : Math.max(0, w - Math.max(need[i], min[i]))));
  const wanted = lack.reduce((a, b) => a + b, 0);
  const free = spare.reduce((a, b) => a + b, 0);
  const move = Math.min(wanted, free);
  if (move < 0.5) return [...widths];
  return widths.map((w, i) => w + (lack[i] * move) / wanted - (free ? (spare[i] * move) / free : 0));
}
