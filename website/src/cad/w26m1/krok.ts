/** Vlna 26, stopa M1 (M26-06, bod 8): jediný krok se čte v jednotném čísle – „v kroku 198“, ne „v krocích 198“ (cs / en / de). */
export const oneStep = (text: string): string =>
  text
    .replace(/v krocích (\d+)(?![\d–]|, ?\d)/g, "v kroku $1")
    .replace(/\(kroky (\d+)\)/g, "(krok $1)")
    .replace(/in steps (\d+)(?![\d–]|, ?\d)/g, "in step $1")
    .replace(/\(steps (\d+)\)/g, "(step $1)")
    .replace(/in (?:den )?Schritten (\d+)(?![\d–]|, ?\d)/g, "in Schritt $1")
    .replace(/\(Schritte (\d+)\)/g, "(Schritt $1)");
