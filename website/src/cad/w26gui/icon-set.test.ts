/** UI26-01: ikony jdou přes jedno místo (icon-set.ts) – výměna sady změní všechna tlačítka, neznámá ikona spadne na dosavadní. */
import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { CadIcon } from "@/components/cad/cad-icons";
import { activeIconSet, isSmallIcon, registerIconSet, setIconSet } from "@/components/cad/icon-set";
import { cadUiFiles } from "./controls-scan";

afterEach(() => setIconSet("line"));
const html = (name: string, className?: string) => renderToStaticMarkup(createElement(CadIcon, { name, className, tone: "cut" }));

describe("sada ikon", () => {
  it("výměna sady na jednom místě, záloha pro neznámé ikony", () => {
    const before = html("hole");
    registerIconSet({ id: "zkouska", draw: (r) => (r.name === "hole" ? createElement("svg", { "data-set": r.small ? "s" : "l" }) : null) });
    setIconSet("zkouska");
    expect(html("hole", "h-4 w-4")).toBe('<svg data-set="s"></svg>');
    expect(html("hole", "h-8 w-8")).toBe('<svg data-set="l"></svg>');
    expect(html("fillet")).toContain("<path");
    setIconSet("line");
    expect(activeIconSet()).toBe("line");
    expect(html("hole")).toBe(before);
  });
  it("velikost z tříd", () => {
    expect([isSmallIcon("h-4 w-4"), isSmallIcon("shrink-0 h-3.5"), isSmallIcon("h-7 w-7")]).toEqual([true, true, false]);
  });
  it("nikdo nečte ikony mimo CadIcon", () => {
    const root = path.resolve(__dirname, "../../components/cad");
    const bad = cadUiFiles(root).filter((f) => !/cad-icons|ext\/(icons|index)/.test(f) && /EXTRA_ICONS/.test(fs.readFileSync(f, "utf8")));
    expect(bad).toEqual([]);
  });
});
