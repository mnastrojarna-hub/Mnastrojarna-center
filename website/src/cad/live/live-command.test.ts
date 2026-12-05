import { describe, expect, it } from "vitest";
import { parseLiveLine, parseLiveScript } from "./live-command";

describe("L5: textové příkazy živé relace", () => {
  it("připojit odkazem / kódem, se jménem (cs/en/de)", () => {
    expect(parseLiveLine('živě připojit https://mnastrojarna.cz/cad/l#ABCDEFGHJK jako "Robot 1"')).toMatchObject({ t: "join", code: "ABCDEFGHJK", name: "Robot 1" });
    expect(parseLiveLine("živě připojit ABCDEFGHJK")).toMatchObject({ t: "join", code: "ABCDEFGHJK", name: null });
    expect(parseLiveLine('live join ABCDEFGHJK as "Bot"')).toMatchObject({ t: "join", code: "ABCDEFGHJK", name: "Bot" });
    expect(parseLiveLine("live beitreten ABCDEFGHJK als Kurt")).toMatchObject({ t: "join", code: "ABCDEFGHJK", name: "Kurt" });
    expect(parseLiveLine("živě připojit nesmysl")).toMatchObject({ t: "join", code: null });
  });
  it("stav, odejít, založit, ukončit; jiné řádky nejsou příkaz živé relace", () => {
    expect(parseLiveLine("živě stav")).toEqual({ t: "status" });
    expect(parseLiveLine("Live Status")).toEqual({ t: "status" });
    expect(parseLiveLine("živě odejít")).toEqual({ t: "leave" });
    expect(parseLiveLine("živě založit")).toEqual({ t: "start" });
    expect(parseLiveLine("živě ukončit")).toEqual({ t: "end" });
    expect(parseLiveLine("živě nesmysl")).toBeNull();
    expect(parseLiveLine("kvádr 10 10 10")).toBeNull();
  });
  it("skript: jen řádky živé relace (komentáře smí) → příkazy; smíšený skript → null (engine)", () => {
    expect(parseLiveScript("# připojení\nživě připojit ABCDEFGHJK jako Agent\nživě stav")?.map((c) => c.t)).toEqual(["join", "status"]);
    expect(parseLiveScript("živě stav\nkvádr 10 10 10")).toBeNull();
    expect(parseLiveScript("")).toBeNull();
  });
});
