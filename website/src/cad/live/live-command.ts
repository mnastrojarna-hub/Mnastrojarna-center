/**
 * Textové příkazy živé relace v konzoli aplikace a `window.mncad.run` (vlna 24, kolo 5 – K13, L5):
 *   živě připojit <odkaz|kód> [jako "Jméno"]   (EN live join … as "Name", DE live beitreten … als "Name")
 *   živě stav · živě odejít · živě založit · živě ukončit
 * Provádějí se v aplikaci (relace drží otevřený CAD), ne v enginu – skript musí obsahovat jen tyto řádky (a komentáře).
 */
import { liveCodeFrom } from "./link";

export type LiveCmd = { t: "join"; code: string | null; raw: string; name: string | null } | { t: "status" } | { t: "leave" } | { t: "start" } | { t: "end" };

const HEAD = /^(?:živě|zive|live)\s+(\S+)\s*(.*)$/i;
const VERB: Record<string, LiveCmd["t"]> = {
  připojit: "join",
  pripojit: "join",
  join: "join",
  beitreten: "join",
  stav: "status",
  status: "status",
  odejít: "leave",
  odejit: "leave",
  leave: "leave",
  verlassen: "leave",
  založit: "start",
  zalozit: "start",
  start: "start",
  starten: "start",
  ukončit: "end",
  ukoncit: "end",
  end: "end",
  beenden: "end",
};

/** jeden řádek; null = není příkaz živé relace */
export function parseLiveLine(line: string): LiveCmd | null {
  const m = HEAD.exec(line.trim());
  if (!m) return null;
  const t = VERB[m[1].toLowerCase()];
  if (!t) return null;
  if (t !== "join") return { t } as LiveCmd;
  let rest = m[2].trim();
  let name: string | null = null;
  const nm = /\s+(?:jako|as|als)\s+(?:"([^"]*)"|„([^“”"]*)[“”"]|(\S+))\s*$/i.exec(rest);
  if (nm) {
    name = (nm[1] ?? nm[2] ?? nm[3] ?? "").trim().slice(0, 40) || null;
    rest = rest.slice(0, nm.index).trim();
  }
  rest = rest.replace(/^["„]|["“”]$/g, "");
  return { t: "join", code: rest ? liveCodeFrom(rest) : null, raw: rest, name };
}

/** celý text: jen příkazy živé relace (a prázdné řádky / komentáře) → seznam; jinak null (běžný skript enginu) */
export function parseLiveScript(text: string): LiveCmd[] | null {
  const out: LiveCmd[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/(^|\s)#.*$/, "").trim();
    if (!line) continue;
    const c = parseLiveLine(line);
    if (!c) return null;
    out.push(c);
  }
  return out.length ? out : null;
}
