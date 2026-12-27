import { describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import type { Feature } from "../types";

/** MG27-11: slovo v uvozovkách, které je zároveň klíčovým slovem, číslem nebo rovinou, zůstane textem */
const WORDS = ["L", "X", "Y", "Z", "V", "R", "H", "D", "S", "O", "A", "XY", "YZ", "osa", "na", "jako", "výška", "název", "text", "díra", "kružnice", "90", "4x", "90°", "M8 x 1", "mm", "KO/2", "A; B", "A:B", "#1", "//", "kvádr 1", "at", "Höhe", "depth"];

const one = (line: string): Feature => {
  const r = parseAgentText(line);
  expect([line, r.errors, r.warnings ?? []]).toEqual([line, [], []]);
  const op = r.ops[0];
  if (op.k !== "feature" && op.k !== "select") throw new Error(line);
  return op.feature;
};

describe("text v uvozovkách je vždy text", () => {
  it.each(WORDS)("„%s“ jako nápis i název", (w) => {
    for (const line of [`text "${w}" výška 20 hloubka 2 v 1 2 3 YZ`, `text YZ „${w}“ výška 20 hloubka 2 v 1 2 3`, `text výška 20 "${w}" hloubka 2 v 1 2 3 YZ`, `text "${w}" height 20 depth 2 at 1 2 3 YZ`, `text "${w}" höhe 20 tiefe 2 bei 1 2 3 YZ`]) {
      expect(one(line)).toMatchObject({ type: "text", text: w, height: 20, depth: 2, position: [1, 2], plane: { name: "YZ", offset: 3 } });
    }
    expect(one(`text "${w}" výška 5 název "${w}"`)).toMatchObject({ text: w, height: 5, name: w });
    expect(one(`kvádr 10 20 30 název "${w}"`)).toMatchObject({ size: [10, 20, 30], name: w });
    expect(one(`válec 10 20 název "${w}" v 1 2 3`)).toMatchObject({ position: [1, 2, 3], name: w });
    expect(one(`skica XZ název "${w}": obdélník 10 10`)).toMatchObject({ type: "sketch", plane: { name: "XZ" }, name: w });
    expect(one(`zaoblit 2 hrany všechny název "${w}"`)).toMatchObject({ radius: 2, name: w });
  });

  it("nápis bez uvozovek a chyby zůstávají jako dřív, zástupce se nikde neukáže", () => {
    expect(one("text ABC výška 5 XZ")).toMatchObject({ text: "ABC", height: 5, plane: { name: "XZ" } });
    const bad = parseAgentText('text "L" hlubka 3');
    expect(bad.errors[0].text).toBe('text "L" hlubka 3');
    expect(JSON.stringify(bad)).not.toContain("\\u0002");
    expect(parseAgentText('text ""').errors).toHaveLength(1);
  });
});
