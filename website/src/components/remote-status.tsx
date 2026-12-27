"use client";
/** Běží vzdálený MCP server? Čte /mcp?stav (předání na webu) – stránka funguje i dřív, než je server nasazený. */
import { useEffect, useState } from "react";
import { REMOTE_STATUS } from "@/content/cad-remote";

type State = "checking" | "up" | "down" | "unknown";

export function RemoteStatus({ t }: { t: Record<State, string> }) {
  const [s, set] = useState<State>("checking");
  useEffect(() => {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 15_000);
    let on = true;
    fetch(REMOTE_STATUS, { cache: "no-store", signal: ac.signal })
      .then(async (r) => {
        if (r.status === 404) return "down" as const;
        const j = (await r.json()) as { ok?: unknown };
        return j.ok === true ? ("up" as const) : ("down" as const);
      })
      .catch(() => "unknown" as const)
      .then((x) => on && set(x))
      .finally(() => clearTimeout(timer));
    return () => {
      on = false;
      ac.abort();
    };
  }, []);
  return (
    <p role="status" data-remote-status={s} className={`mt-4 w-fit rounded-md border px-3 py-1.5 text-[14px] font-semibold ${s === "up" ? "border-[#1d6b3a]/40 bg-[#e9f6ee] text-[#17572f]" : s === "checking" ? "border-ink-700/20 text-ink-700/80" : "border-[#8a5a00]/40 bg-[#fdf4e1] text-[#6b4600]"}`}>
      {t[s]}
    </p>
  );
}
