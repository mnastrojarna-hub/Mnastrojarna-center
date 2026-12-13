/**
 * Vlna 25 kolo 11 (stopa drw – A18): celkové rozměry (Chytré kóty `ov:x/y/z`) se umisťují až po popisech děr. Popis
 * „4× Ø8 skrz“ s policí těsně pod rohem pohledu pak ležel přesně na prodloužení spodní hrany pohledu – kudy vede vynášecí
 * čára celkové kóty – a celková kóta 60 se „nevešla“ (✗ R8 drawing.dims-incomplete). Stalo se to u desky s kapsou,
 * jakmile list dostal řez středem kapsy (další pohled, méně místa vlevo od horního pohledu).
 *
 * Když celková kóta vypadne, Chytré kóty se naplánují znovu s rezervovanými „koridory“: text popisu nesmí ležet na
 * prodloužení hran pohledu (tam vedou vynášecí čáry celkových rozměrů). Nevejde-li se popis jinak, použije se dosavadní
 * poloha. Listy, kde se celkové kóty vešly, se nemění.
 */
type Box = { x0: number; y0: number; x1: number; y1: number };

/** jak daleko od pohledu se koridor hlídá [mm listu] – nejvzdálenější řada kót (ROW0 + 6 × ROW_STEP ≈ 50) */
const REACH = 52;
const PAD = 0.3;

/** text leží na prodloužení některé hrany pohledu `r` (vně pohledu, do vzdálenosti REACH) */
export function onEdgeCorridor(texts: readonly Box[], r: Box): boolean {
  const hitH = (b: Box, y: number) => b.y0 - PAD < y && b.y1 + PAD > y && ((b.x1 > r.x1 && b.x0 < r.x1 + REACH) || (b.x0 < r.x0 && b.x1 > r.x0 - REACH));
  const hitV = (b: Box, x: number) => b.x0 - PAD < x && b.x1 + PAD > x && ((b.y1 > r.y1 && b.y0 < r.y1 + REACH) || (b.y0 < r.y0 && b.y1 > r.y0 - REACH));
  return texts.some((b) => hitH(b, r.y0) || hitH(b, r.y1) || hitV(b, r.x0) || hitV(b, r.x1));
}
