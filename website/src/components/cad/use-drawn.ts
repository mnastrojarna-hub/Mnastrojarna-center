"use client";
/** Letadlo z otevřeného draku pro okna Let a Kabina (vlna 28, LT28-09 a 12): model se jednou zváží a znovu, když se změní. */
import { useEffect, useMemo, useRef, useState } from "react";
import { tr } from "@/cad/i18n";
import { modelRev } from "@/cad/engine/result-key";
import type { CadDoc } from "@/cad/types";
import { lastReport, setLastReport } from "@/cad/w28drak/text";
import type { Drawn } from "@/cad/w28let/craft";

export type Weighed = Drawn & { rev: string };
/** `open` = otevřený drak nebo nic, `on` = okno ho chce; `plane` je až po zvážení současné podoby */
export function useDrawn(open: CadDoc | null, on: boolean, run: (line: string) => unknown): { craft: { text: string; rev: string } | null; plane: Weighed | null; fail: string | null } {
  const craft = useMemo(() => open && { text: String(open.generator?.params.text ?? ""), rev: modelRev(open) }, [open]);
  // letadlo z draku: model se jednou zváží a znovu, když se změní
  const [drawn, setDrawn] = useState<(Drawn & { rev: string }) | null>(null);
  const [fail, setFail] = useState<string | null>(null);
  const runNow = useRef(run);
  runNow.current = run;
  const wants = on && !!craft && drawn?.rev !== craft.rev;
  useEffect(() => {
    if (!wants || !craft) return;
    let live = true;
    setFail(null);
    setLastReport(null);
    void Promise.resolve(runNow.current("drak hmotnost; bez kolizí")).then((t) => {
      if (!live) return;
      const w = lastReport()?.w;
      if (w) setDrawn({ text: craft.text, rev: craft.rev, w: { total: w.total, model: w.model, given: w.given, cog: w.cog, I: w.I, bad: w.bad } });
      else setFail(String(t).split("\n").find((l) => /^✗/.test(l.trim()))?.replace(/^\s*✗\s*/, "") ?? tr("Drak se nepodařilo zvážit; důvod je v protokolu."));
    });
    return () => void (live = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wants, craft?.rev]);
  return { craft, plane: on && craft && drawn?.rev === craft.rev ? drawn : null, fail };
}
