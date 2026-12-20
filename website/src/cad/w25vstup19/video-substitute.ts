/**
 * Kolo 19 vlny 25, stopa „vstup“ – N19-11: `pohyb export webm` v CLI.
 *
 * CLI nemá kodér WebM (VP8 / VP9 je jen v prohlížeči) a uloží animované PNG (APNG) se stejným časováním; hotový soubor se
 * přečte zpět (počet snímků, délka, CRC – jinak ✗ motion.video-failed). Ověřená náhrada byla dřív ⚠ s radou „informace – nic
 * neopravuj“ – každá zakázka s videem ji automaticky hlásila jako zádrhel (fronta 3×), přitom nebylo co opravit. Teď:
 * ověřená úplná náhrada = ℹ (týž kód, text + nabídka formátů), ⚠ zůstává, jen když se obraz v části snímků nemění
 * (`partial` / `static`) – to je skutečný nález.
 */
import { tr } from "../i18n";
import type { CodeLevel } from "../engine/codes";

/** úroveň a text záznamu motion.video-format podle ověření hotového APNG */
export function videoFormatEntry(out: { text: string; check: { verdict: string } | null }): { level: CodeLevel; args: string[] } {
  const ok = out.check?.verdict === "ok";
  const offer = tr(
    "jiný formát: MP4 ani GIF CLI nevyrábí – WebM vytvoří aplikace v prohlížeči (stejný příkaz pohyb export webm), sekvenci PNG s časováním pohyb export png (ZIP, v casovani.txt příkaz ffmpeg pro WebM / MP4)",
  );
  return { level: ok ? "note" : "warn", args: [`${out.text.replace(/^⚠\s*/, "")} · ${offer}`] };
}
