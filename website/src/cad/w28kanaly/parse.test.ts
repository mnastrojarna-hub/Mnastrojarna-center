import { describe, expect, it } from "vitest";
import { channelLine, parseChannelLine, type ChannelRunCmd } from "./parse";

const run = (t: string) => parseChannelLine(t) as ChannelRunCmd;
describe("zápis příkazu proudění (SI28-05)", () => {
  it("seznam otvorů a cizí příkazy", () => {
    expect(parseChannelLine("proudění otvory")).toEqual({ k: "list" });
    expect(parseChannelLine("flow openings")).toEqual({ k: "list" });
    expect(parseChannelLine("strömung öffnungen")).toEqual({ k: "list" });
    expect(parseChannelLine("potrubí voda průtok 5")).toBeNull();
    expect(parseChannelLine("teplo proudění ostatní 10 20")).toBeNull();
  });
  it("česky, anglicky a německy totéž", () => {
    const cs = run("proudění olej 46 40 vstup 1 průtok 20 l/min výstup F5 tlak 2 bar výstup E7 dovoleno 0,5 bar jemně obrázek");
    expect(cs).toMatchObject({ fluid: { kind: "oil", vg: 46, t: 40 }, inlets: [{ at: { by: "n", n: 1 } }], outlets: [{ at: { by: "F", n: 5 }, p: 2e5 }, { at: { by: "E", n: 7 } }], limit: 5e4, quality: "fine", picture: true });
    expect(cs.inlets[0].flow).toBeCloseTo(20 / 60_000, 12);
    expect(run("flow oil 46 40 inlet 1 flow 20 l/min outlet F5 pressure 2 bar outlet E7 allowed 0.5 bar fine picture")).toEqual(cs);
    expect(run("strömung öl 46 40 einlass 1 durchfluss 20 l/min auslass F5 druck 2 bar auslass E7 zulässig 0.5 bar fein bild")).toEqual(cs);
    expect(run(channelLine(cs))).toEqual({ ...cs, inlets: [{ at: cs.inlets[0].at, flow: expect.closeTo(cs.inlets[0].flow!, 12) }] });
  });
  it("vlastní tekutina a rychlost na vstupu", () => {
    const c = run("proudění tekutina hustota 1100 viskozita 5 cP vstup 2 rychlost 1,5 m/s");
    expect(c).toMatchObject({ fluid: { kind: "liquid", rho: 1100, mu: 0.005 }, inlets: [{ at: { by: "n", n: 2 }, speed: 1.5 }], outlets: [] });
    expect(run(channelLine(c))).toEqual(c);
  });
  it.each([
    ["proudění vstup 1 průtok 5", /chybí tekutina/],
    ["proudění voda výstup 1", /chybí vstup/],
    ["proudění voda vstup 1 výstup 2", /vstup 1 nemá průtok/],
    ["proudění voda průtok 5 vstup 1", /patří za vstup/],
    ["proudění voda vstup 1 průtok 5 tlak 3 bar", /patří za výstup/],
    ["proudění voda vstup 1 průtok 5 kg", /nerozumím „kg“/],
    ["proudění voda vstup A průtok 5", /čekám číslo otvoru/],
    ["proudění voda vzduch vstup 1 průtok 5", /zadaná dvakrát/],
    ["proudění tekutina vstup 1 průtok 5", /hustotu i viskozitu/],
  ])("%s", (t, want) => expect(() => parseChannelLine(t)).toThrow(want));
});
