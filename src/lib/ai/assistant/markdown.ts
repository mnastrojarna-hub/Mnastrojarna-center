// Jednoduchý markdown odpovědí AI asistenta → bloky (odstavec, nadpis, seznam, tabulka, kód). Bez HTML.

export type MdBlock =
  | { type: "p"; text: string }
  | { type: "h"; level: number; text: string }
  | { type: "ul" | "ol"; items: string[] }
  | { type: "table"; head: string[]; rows: string[][]; align: ("left" | "right")[] }
  | { type: "code"; text: string };

const cells = (line: string) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
const isRow = (line: string) => /^\s*\|.*\|\s*$/.test(line);
const isSep = (line: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line);
const NUMERIC = /^[-+−]?[\d\s .,]+(\s?(Kč|CZK|EUR|€|USD|\$|%|ks|dní|dnů|dny))?$/i;

export function parseMarkdown(src: string): MdBlock[] {
  const lines = String(src ?? "").replace(/\r\n?/g, "\n").split("\n");
  const out: MdBlock[] = [];
  let para: string[] = [];
  const flush = () => { if (para.length) { out.push({ type: "p", text: para.join("\n") }); para = []; } };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      flush();
      const buf: string[] = [];
      for (i++; i < lines.length && !/^\s*```/.test(lines[i]); i++) buf.push(lines[i]);
      out.push({ type: "code", text: buf.join("\n") });
      continue;
    }
    if (isRow(line) && i + 1 < lines.length && isSep(lines[i + 1])) {
      flush();
      const head = cells(line);
      const rows: string[][] = [];
      for (i += 2; i < lines.length && isRow(lines[i]); i++) rows.push(cells(lines[i]).slice(0, head.length));
      i--;
      // číselné sloupce (částky, počty) doprava
      const align = head.map((_, c) => {
        const vals = rows.map((r) => (r[c] ?? "").replace(/\*\*/g, "")).filter(Boolean);
        return vals.length > 0 && vals.every((v) => NUMERIC.test(v) && /\d/.test(v)) ? "right" as const : "left" as const;
      });
      out.push({ type: "table", head, rows, align });
      continue;
    }
    const h = /^\s{0,3}(#{1,4})\s+(.*)$/.exec(line);
    if (h) { flush(); out.push({ type: "h", level: h[1].length, text: h[2].trim() }); continue; }
    const li = /^\s*([-*•]|\d{1,3}[.)])\s+(.*)$/.exec(line);
    if (li) {
      flush();
      const type = /\d/.test(li[1]) ? "ol" as const : "ul" as const;
      const items: string[] = [];
      for (; i < lines.length; i++) {
        const m = /^\s*([-*•]|\d{1,3}[.)])\s+(.*)$/.exec(lines[i]);
        if (m) items.push(m[2]);
        else if (/^\s{2,}\S/.test(lines[i]) && items.length) items[items.length - 1] += `\n${lines[i].trim()}`;
        else break;
      }
      i--;
      out.push({ type, items });
      continue;
    }
    if (!line.trim()) { flush(); continue; }
    para.push(line);
  }
  flush();
  return out;
}

export type MdInline = { text: string; bold?: boolean; italic?: boolean; code?: boolean };

/** **tučně**, *kurzíva*, `kód` → úseky textu. */
export function parseInline(text: string): MdInline[] {
  const out: MdInline[] = [];
  const re = /(\*\*([^*\n]+)\*\*|`([^`\n]+)`|\*([^*\n]+)\*)/g;
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    if (m[2] !== undefined) out.push({ text: m[2], bold: true });
    else if (m[3] !== undefined) out.push({ text: m[3], code: true });
    else out.push({ text: m[4], italic: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}
