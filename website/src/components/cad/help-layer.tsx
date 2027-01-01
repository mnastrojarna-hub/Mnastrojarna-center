"use client";
/**
 * UI26-08: vysvětlivky pro všechny prvky, které nemají vlastní mikronávod ani `title`. Jediný posluchač na dokumentu – nové tlačítko
 * nebo pole tak dostane vysvětlivku samo. Myš: 350 ms nad prvkem, klávesnice: hned při přechodu Tabem, dotyk: podržení 500 ms (příkaz se
 * nespustí). Bublinu kreslí společná vrstva mikronávodů, umístí ji vedle prvku a nikdy přes otevřenou nabídku.
 */
import { useEffect } from "react";
import { controlHelp, type ControlInfo, type ControlKind } from "@/cad/w26gui/control-help";
import { MicroTipLayer, ghostHover, hideTip, hideTipOf, lastWasTouch, microTipsEnabled, showTip } from "./micro-tip";

const SEL = "button, input, select, textarea, summary, [role=button], [role=tab], [role=switch], [role=checkbox], [role=option]";
const DELAY = 350;
const HOLD = 500;

const text = (e: Element | null | undefined) => (e?.textContent ?? "").replace(/\s+/g, " ").trim();

/** Popisek prvku z přístupného jména, <label>, vlastního textu nebo popisku vedle něj. */
export function controlLabel(el: HTMLElement): string {
  const by = el.getAttribute("aria-labelledby");
  const own = el.getAttribute("aria-label") || (by && text(document.getElementById(by)));
  if (own) return own;
  const field = /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName);
  if (!field && text(el)) return text(el);
  const labels = (el as HTMLInputElement).labels;
  if (labels?.length) {
    const c = labels[0].cloneNode(true) as HTMLElement;
    c.querySelectorAll("select, option, input, textarea").forEach((x) => x.remove());
    if (text(c)) return text(c);
  }
  const ph = el.getAttribute("placeholder");
  // popisek před prvkem (řádek „Název | pole“), nejvýš o tři úrovně výš
  for (let n: HTMLElement | null = el, i = 0; n && i < 4; n = n.parentElement, i++) {
    for (let p = n.previousElementSibling; p; p = p.previousElementSibling) if (!p.matches("input, select, textarea, svg, script, style") && text(p)) return text(p).slice(0, 80);
  }
  return ph || (el as HTMLInputElement).title || text(el.closest("fieldset")?.querySelector("legend")) || "";
}

function groupOf(el: HTMLElement): string {
  for (let n = el.parentElement, i = 0; n && i < 12; n = n.parentElement, i++) {
    const g = n.getAttribute("aria-label") ?? n.getAttribute("data-help-group");
    if (g) return g;
    const h = n.querySelector(":scope > h2, :scope > h3, :scope > p, :scope > legend, :scope > div > p");
    if (h && !h.contains(el) && text(h) && text(h).length < 60) return text(h);
  }
  return "";
}

export function controlInfo(el: HTMLElement): ControlInfo {
  const tag = el.tagName;
  const type = (el.getAttribute("type") ?? "").toLowerCase();
  const role = el.getAttribute("role") ?? "";
  const pressed = el.getAttribute("aria-pressed") ?? el.getAttribute("aria-checked") ?? el.getAttribute("aria-selected");
  let kind: ControlKind = "button";
  if (tag === "SELECT") kind = "select";
  else if (tag === "SUMMARY") kind = "summary";
  else if (tag === "TEXTAREA") kind = "text";
  else if (tag === "INPUT") kind = type === "checkbox" ? "toggle" : type === "radio" ? "option" : type === "range" ? "range" : type === "color" ? "color" : type === "file" ? "file" : type === "number" || /decimal|numeric/.test(el.getAttribute("inputmode") ?? "") || el.classList.contains("font-mono") ? "number" : "text";
  else if (role === "switch" || role === "checkbox") kind = "toggle";
  else if (role === "tab" || role === "option" || pressed !== null) kind = "option";
  // MO28-108: nadpis oddílu, který jen rozbaluje (nabídky mají aria-haspopup)
  else if (tag === "BUTTON" && el.hasAttribute("aria-expanded") && !el.hasAttribute("aria-haspopup")) kind = "summary";
  return { kind, label: controlLabel(el), group: groupOf(el), help: el.dataset.help, pressed: tag === "INPUT" ? (el as HTMLInputElement).checked : pressed === "true", disabled: (el as HTMLButtonElement).disabled };
}

/** Prvek, který potřebuje vysvětlivku odsud (vlastní mikronávod nebo `title` má přednost). */
function target(t: EventTarget | null, touch = false): HTMLElement | null {
  const el = t instanceof Element ? (t.closest<HTMLElement>(SEL) ?? t.closest("label")?.querySelector<HTMLElement>(SEL)) : null;
  if (!el || el.closest("[data-tip-id], [data-help-none]")) return null;
  // na dotyku se `title` sám nikdy neukáže
  if (!touch && (el.title || el.closest("[title]:not([title=''])"))) return null;
  return el;
}

export function HelpLayer() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cur: HTMLElement | null = null;
    let held = false;
    let start = { x: 0, y: 0 };
    /** místo posledního stisku myši, dokud se ukazatel nepohne: tlačítko, které se tam teprve objevilo, vysvětlivku samo neukáže */
    let rest: { x: number; y: number } | null = null;
    const stop = () => clearTimeout(timer);
    const leave = () => {
      stop();
      if (cur) hideTipOf(cur); // tlačítko pásu, na které se právě přejelo, už svou bublinu odpočítává
      cur = null;
    };
    let key = "";
    const show = (el: HTMLElement) => {
      const own = el.title || el.closest<HTMLElement>("[title]")?.title;
      const info = controlInfo(el);
      const h = controlHelp(info) ?? (own ? { title: own, text: "" } : null);
      if (!h || !el.isConnected) return false;
      showTip(() => ({ id: "control", ctx: "help", label: h.title, hint: own && own !== h.title ? own : h.text, place: el.closest("[data-cad-menu]") ? "side" : "below" }), el);
      return true;
    };
    /** prvek najel pod stojící myš – vysvětlí se, jakmile se myš opravdu pohne */
    let ghost = false;
    const over = (e: PointerEvent, moved?: true) => {
      if (e.pointerType === "touch" || !microTipsEnabled()) return;
      const el = target(e.target);
      ghost = !!el && !moved && ghostHover(e);
      if (el === cur || ghost || (rest && Math.hypot(e.clientX - rest.x, e.clientY - rest.y) < 4)) return;
      leave();
      if (!el || e.buttons || (document.querySelector("[data-cad-menu][role=menu]") && !el.closest("[data-cad-menu]"))) return;
      cur = el;
      timer = setTimeout(() => cur === el && show(el), DELAY);
    };
    const hover = (e: PointerEvent) => over(e);
    const down = (e: PointerEvent) => {
      stop();
      held = false;
      rest = e.pointerType === "touch" ? null : { x: e.clientX, y: e.clientY };
      if (e.pointerType !== "touch" || !microTipsEnabled()) return hideTip();
      const el = target(e.target, true);
      if (!el || /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) return;
      start = { x: e.clientX, y: e.clientY };
      timer = setTimeout(() => (held = show(el)), HOLD);
    };
    const move = (e: PointerEvent) => {
      if (rest && Math.hypot(e.clientX - rest.x, e.clientY - rest.y) >= 4) {
        rest = null;
        ghost = true; // prvek, který se po zavření okna objevil pod myší, vysvětlí se až po pohybu
      }
      if (ghost && Math.hypot(e.movementX, e.movementY) > 0) {
        ghost = false;
        if (!cur) over(e, true);
      }
      // vlna 27: bublina z klávesnice (fokus se po zavření okna vrátil na prvek) zmizí i odjetím myší
      if (e.pointerType !== "touch" && cur && !cur.contains(e.target as Node) && target(e.target) !== cur && Math.hypot(e.movementX, e.movementY) > 0) leave();
      if (e.pointerType === "touch" && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) stop();
    };
    const up = (e: PointerEvent) => e.pointerType === "touch" && stop();
    const click = (e: MouseEvent) => {
      if (!held) return;
      held = false;
      e.preventDefault();
      e.stopPropagation();
    };
    const focus = (e: FocusEvent) => {
      if (!microTipsEnabled() || lastWasTouch()) return;
      const el = target(e.target);
      if (key !== "Tab" && !key.startsWith("Arrow")) return; // fokus vrácený po Esc nebo Enteru bublinu neukáže
      if (!el || el.tagName === "INPUT" || el.tagName === "TEXTAREA" || !el.matches(":focus-visible")) return; // u psaní by bublina překážela
      cur = el;
      show(el);
    };
    const keys = (e: KeyboardEvent) => (key = e.key);
    document.addEventListener("keydown", keys, true);
    document.addEventListener("pointerover", hover, true);
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("pointermove", move, true);
    document.addEventListener("pointerup", up, true);
    document.addEventListener("pointercancel", stop, true);
    document.addEventListener("click", click, true);
    document.addEventListener("focusin", focus);
    document.addEventListener("focusout", leave);
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      stop();
      document.removeEventListener("keydown", keys, true);
      document.removeEventListener("pointerover", hover, true);
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("pointermove", move, true);
      document.removeEventListener("pointerup", up, true);
      document.removeEventListener("pointercancel", stop, true);
      document.removeEventListener("click", click, true);
      document.removeEventListener("focusin", focus);
      document.removeEventListener("focusout", leave);
      document.documentElement.removeEventListener("pointerleave", leave);
    };
  }, []);
  return <MicroTipLayer />;
}
