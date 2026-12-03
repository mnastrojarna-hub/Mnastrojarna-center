import { describe, expect, it } from "vitest";
import { newExtFeature } from "../defaults";
import { emptyDoc } from "../types";
import "./index";
import { cutList, cutListCsv, cutListText } from "./weld-layout";

describe("B134 kusovník řezů – jedna konvence úhlu řezu v panelu i CSV", () => {
  it("kolmý řez = 0° v obou, pokos 45° v obou, konvence v titulku", () => {
    const d = emptyDoc("Rám");
    const f = newExtFeature(d, "weld.frame", {});
    if (f.type === "ext") f.data = { ...f.data, family: "shs", w: 30, h: 30, t: 2, width: 500, depth: 400, height: 300 };
    const doc = { ...d, features: [f] };
    const { rows } = cutList(doc);
    const angles = rows.flatMap((r) => [r.angleA, r.angleB]);
    expect(angles).toContain(0);
    expect(angles).toContain(45);
    const text = cutListText(doc);
    const csv = cutListCsv(doc).replace(/^﻿/, "").split("\r\n");
    expect(text).toContain("odklon od kolmého řezu");
    expect(text).not.toContain("90°");
    expect(csv[0]).toContain("Řez A [° od kolmého řezu]");
    const tLines = text.split("\n").slice(2, 2 + rows.length);
    rows.forEach((r, i) => {
      const cells = csv[i + 1].split(";");
      expect([Number(cells[4]), Number(cells[5])]).toEqual([r.angleA, r.angleB]);
      expect(tLines[i]).toMatch(new RegExp(`\\s${r.angleA}°\\s+${r.angleB}°\\s`));
    });
  });
});
