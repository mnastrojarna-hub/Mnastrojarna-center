"use client";
/**
 * Otevřený projekt nese hlášení, která prostředí agenta (ChatGPT a spol.) neodeslalo – cad/w28hlaseni/unsent.ts. Hlásit se musí
 * 100 %: na našem webu se tato hlášení po otevření odešlou SAMA, bez kliknutí. Karta jen krátce oznámí, že se tak stalo
 * (zavře se sama). Odesílá stejný kanál jako každé jiné hlášení – jen náš server a mimo automatizovaný prohlížeč; jinak zůstanou
 * ve frontě a odejdou příště. Obsah: verze, kód a příkaz, nikdy model ani výkresy.
 */
import { useEffect, useState } from "react";
import { tr } from "@/cad/i18n";
import { unsentIn } from "@/cad/w28hlaseni/unsent";
import { browserReporter } from "../auto-report-browser";
import { StackSlot } from "../w27oznameni/slot";

let sink: ((raw: unknown) => void) | null = null;
/** po otevření souboru projektu – zařadí a hned odešle (bez dotazu) */
export function offerUnsent(raw: unknown): void {
  sink?.(raw);
}

export function UnsentCard() {
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    sink = (raw) => {
      const rep = browserReporter();
      const list = rep.undelivered(unsentIn(raw));
      if (!list.length) return;
      void rep.adopt(list).then((left) => {
        const done = list.length - left;
        setNote(left ? tr("Z projektu se odesílá {0} neodeslaných hlášení chyb, {1} čeká na připojení a odejde samo.", done, left) : tr("Z projektu se automaticky odeslala neodeslaná hlášení chyb: {0}. Děkujeme.", done));
      });
    };
    return () => {
      sink = null;
    };
  }, []);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 7000);
    return () => clearTimeout(t);
  }, [note]);
  if (!note) return null;
  return (
    <StackSlot name="note">
      <div data-unsent-note role="status" className="pointer-events-none rounded-md border border-[#cfd6de] bg-white/95 px-3 py-1.5 text-[12px] text-[#26303b] shadow">
        {note}
      </div>
    </StackSlot>
  );
}
