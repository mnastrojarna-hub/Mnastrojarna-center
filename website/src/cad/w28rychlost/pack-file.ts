/**
 * Vlna 28 (VE28-12): velký projekt `.mcad` se ukládá zabalený (gzip). Hotové tvary a tělesa jsou v JSON zapsané textem, který má
 * o třetinu víc bajtů; celý motor má 37 MB, zabalený 28 MB. Malý projekt zůstává čitelný text, aby šel otevřít v editoru i skriptem.
 *
 * Čtení pozná obojí podle prvních bajtů, takže každé místo, které projekt otevírá, jde přes `readProjectText`.
 */
export const PACK_FROM = 4 * 1048576;
/** víc rozbaleného textu než tohle už není projekt, ale nastražený soubor */
const MAX_TEXT = 1536 * 1048576;

export const isPacked = (b: Uint8Array) => b[0] === 0x1f && b[1] === 0x8b;

/** bajty souboru projektu; menší než mez beze změny */
export async function packProject(data: Uint8Array, from = PACK_FROM): Promise<Uint8Array> {
  if (data.length < from || isPacked(data) || typeof CompressionStream !== "function") return data;
  return new Uint8Array(await new Response(new Blob([data as BlobPart]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
}

/** text projektu ze souboru, ať je zabalený nebo ne */
export async function readProjectText(src: Blob | Uint8Array): Promise<string> {
  const blob = src instanceof Uint8Array ? new Blob([src as BlobPart]) : src;
  if (!isPacked(new Uint8Array(await blob.slice(0, 2).arrayBuffer()))) return blob.text();
  const reader = blob.stream().pipeThrough(new DecompressionStream("gzip")).getReader();
  const dec = new TextDecoder();
  const parts: string[] = [];
  for (let size = 0; ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((size += value.length) > MAX_TEXT) {
      await reader.cancel();
      throw new Error("project-size");
    }
    parts.push(dec.decode(value, { stream: true }));
  }
  return parts.join("") + dec.decode();
}
