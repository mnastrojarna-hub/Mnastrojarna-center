/** Řetězec STEP (ISO 10303-21): apostrof zdvojit, znaky mimo ASCII jako \X2\HHHH…\X0\ (UTF-16), zpětné lomítko jako \\. */
export function stepString(t: string): string {
  let out = "";
  let wide = "";
  const flush = () => {
    if (wide) out += `\\X2\\${wide}\\X0\\`;
    wide = "";
  };
  for (let i = 0; i < t.length; i++) {
    const c = t.charCodeAt(i);
    if (c >= 0x20 && c <= 0x7e) {
      flush();
      out += c === 0x27 ? "''" : c === 0x5c ? "\\\\" : t[i];
    } else wide += c.toString(16).toUpperCase().padStart(4, "0");
  }
  flush();
  return out;
}
