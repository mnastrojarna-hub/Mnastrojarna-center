"use client";

import { useEffect } from "react";
import { isAutomation } from "@/lib/automation";
import { jeOstryWeb } from "./web-update";

/** vyhledávače a jiné stroje, které stránku jen čtou */
const ROBOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit/i;

export const pocitatNavstevu = (host: string, ua: string, stroj: boolean, vyrazen: boolean) => jeOstryWeb(host) && !stroj && !vyrazen && !ROBOT.test(ua);

/**
 * Návštěva webu do vlastního počítadla (public/cad/pocitadlo). Neodchází nic než „někdo otevřel stránku“, nic se neukládá do
 * prohlížeče a různé návštěvníky pozná až server denním otiskem, který po skončení období smaže.
 */
export function VisitCount() {
  useEffect(() => {
    let vyrazen = false; // majitel, který se v přehledu odškrtl
    let zkouska = false;
    try {
      vyrazen = localStorage.getItem("mcad.pocitadlo.ne") === "1";
      zkouska = localStorage.getItem("mcad.pocitadlo.zkouska") === "1";
    } catch {
      /* soukromé okno */
    }
    if (!zkouska && !pocitatNavstevu(location.hostname, navigator.userAgent, isAutomation(), vyrazen)) return;
    const t = setTimeout(() => {
      void fetch("/cad/pocitadlo/", { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"kdo":"navsteva","cim":"prohlizec"}', credentials: "omit", keepalive: true }).catch(() => undefined);
    }, 3000); // až po načtení stránky; kdo hned odejde, není návštěva
    return () => clearTimeout(t);
  }, []);
  return null;
}
