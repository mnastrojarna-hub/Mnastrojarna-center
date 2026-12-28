"use client";
/**
 * Vlna 25 kolo 16 (stopa gui2, GUI16-05): zapnutí tmavého motivu CADu v prohlížeči.
 *
 * Motiv se řídí volbou Nastavení → Zobrazení → Motiv (podle systému / světlý / tmavý); „podle systému“ sleduje
 * `prefers-color-scheme` i za běhu. V tmavém motivu dostane <html> atribut `data-mncad-theme="dark"` a do stránky se vloží
 * styl s tmavými pravidly tříd (dark-theme.ts) – pro třídy, které v dokumentu jsou, a průběžně pro nově přidané prvky
 * (dialogy, nabídky, panely; MutationObserver – jen nové názvy tříd, každý se zpracuje jednou).
 */
import { useEffect, useState } from "react";
import { DARK_BASE_CSS, darkRuleFor, resolveTheme, type CadTheme } from "./dark-theme";
import { noteBug } from "../w28hlaseni/quiet";

const STYLE_ID = "mncad-dark-theme";

function systemDark(): boolean {
  try {
    return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;
  } catch (bug0) {
    noteBug(bug0, "use-cad-theme.systemDark");
    return false;
  }
}

/** výsledný motiv podle volby a systému (sleduje změnu systému) */
export function useResolvedTheme(pref: CadTheme | undefined): "light" | "dark" {
  const [sys, setSys] = useState(systemDark);
  useEffect(() => {
    if (typeof matchMedia !== "function") return;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const on = () => setSys(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return resolveTheme(pref, sys);
}

/** tmavá pravidla pro třídy v dokumentu; vrací funkci, která pravidla a sledování odstraní */
function installDark(): () => void {
  const el = document.createElement("style");
  el.id = STYLE_ID;
  el.textContent = DARK_BASE_CSS;
  document.head.appendChild(el);
  const seen = new Set<string>();
  const add = (root: Element, deep = true) => {
    const rules: string[] = [];
    const take = (e: Element) => {
      const cl = e.getAttribute("class");
      if (!cl) return;
      for (const c of cl.split(/\s+/)) {
        if (!c || seen.has(c)) continue;
        seen.add(c);
        const r = darkRuleFor(c);
        if (r) rules.push(r);
      }
    };
    take(root);
    if (deep) root.querySelectorAll("[class]").forEach(take);
    if (rules.length) el.appendChild(document.createTextNode("\n" + rules.join("\n")));
  };
  add(document.documentElement);
  const mo = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === "attributes" && m.target instanceof Element) add(m.target, false); // jen změněný prvek
      else m.addedNodes.forEach((n) => n instanceof Element && add(n));
    }
  });
  mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
  return () => {
    mo.disconnect();
    el.remove();
  };
}

/** zapne / vypne tmavý motiv celé stránky CADu (i dialogů mimo kořen aplikace) */
export function useCadTheme(pref: CadTheme | undefined): "light" | "dark" {
  const theme = useResolvedTheme(pref);
  useEffect(() => {
    const html = document.documentElement;
    html.dataset.mncadTheme = theme;
    if (theme !== "dark") {
      html.style.colorScheme = "";
      return () => {
        delete html.dataset.mncadTheme;
      };
    }
    html.style.colorScheme = "dark";
    const off = installDark();
    return () => {
      off();
      html.style.colorScheme = "";
      delete html.dataset.mncadTheme;
    };
  }, [theme]);
  return theme;
}
