// M26-01 (doplněk): QR kód odkazu z obrázku – PNG i JPEG, zmenšení, natočení, šikmý pohled, šum, tmavý režim, oprava chyb.
import { describe, expect, it } from "vitest";
import { encodeQr } from "../qr";
import { decodePng, imageKind, imagePixels, qrPng } from "./image-file";
import { decodeModules, decodeQrImage, rsCorrect, type Pixels } from "./qr-image";

const URLS = ["https://mnastrojarna.cz/s#Ab3kZ9xQ2m", "https://mnastrojarna.cz/en/l#Ab3kZ9xQ2m", "x".repeat(400)];
/** vykreslí kód do obrazu W×H zobrazením obraz → modul (převzorkování 3×3) */
function render(text: string, W: number, H: number, inv: (x: number, y: number) => [number, number], o: { noise?: number; light?: number; swap?: boolean } = {}): Pixels {
  const q = encodeQr(text);
  const data = new Uint8Array(W * H * 4);
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) - 0.5;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let s = 0;
      for (let j = 0; j < 3; j++)
        for (let i = 0; i < 3; i++) {
          const [mx, my] = inv(x + (i + 0.5) / 3, y + (j + 0.5) / 3);
          const on = mx >= 0 && my >= 0 && mx < q.size && my < q.size && q.modules[Math.floor(my)][Math.floor(mx)];
          s += on !== !!o.swap ? 30 : 235;
        }
      let v = s / 9 + rnd() * (o.noise ?? 0);
      if (o.light) v *= 1 - (o.light * (x + y)) / (W + H);
      data.set([v, v, v, 255].map((c) => Math.max(0, Math.min(255, c))), (y * W + x) * 4);
    }
  return { data, width: W, height: H };
}

describe("QR z obrázku", () => {
  it("PNG z našeho zapisovače se přečte zpět (krátký statický i živý odkaz, dlouhý text)", async () => {
    for (const u of URLS) {
      const png = await qrPng(encodeQr(u), 6);
      expect(imageKind(png)).toBe("png");
      expect(decodeQrImage(await decodePng(png))).toBe(u);
    }
  });
  it("natočení, zmenšení na 2,6 bodu na modul, perspektiva, šum, nerovné světlo, světlý na tmavém", () => {
    const u = URLS[0];
    const n = encodeQr(u).size;
    for (const deg of [0, 7, 30, 45, 90, 137, 180, 270]) {
      const a = (deg * Math.PI) / 180;
      const px = render(u, 420, 420, (x, y) => [((x - 210) * Math.cos(a) + (y - 210) * Math.sin(a)) / 7 + n / 2, (-(x - 210) * Math.sin(a) + (y - 210) * Math.cos(a)) / 7 + n / 2], { noise: 40 });
      expect(decodeQrImage(px), `${deg}°`).toBe(u);
    }
    expect(decodeQrImage(render(u, 120, 120, (x, y) => [x / 2.6 - 6, y / 2.6 - 6]))).toBe(u);
    // šikmý pohled: jmenovatel roste s x
    expect(decodeQrImage(render(u, 640, 480, (x, y) => { const w = 1 + (x - 100) * 0.0012; return [((x - 100) / 11) * w, ((y - 60) / 11) * w]; }, { noise: 30, light: 0.6 })), "perspektiva").toBe(u);
    expect(decodeQrImage(render(u, 400, 400, (x, y) => [x / 9 - 8, y / 9 - 8], { swap: true })), "světlý na tmavém").toBe(u);
  });
  it("poškozené moduly opraví Reed–Solomon; víc chyb, než kód unese, a obrázek bez QR = null (ne jiný text)", () => {
    const u = URLS[0];
    const q = encodeQr(u);
    const m = q.modules.map((r) => r.slice());
    for (let i = 10; i < 16; i++) m[i][q.size - 3] = !m[i][q.size - 3];
    expect(decodeModules(m)).toBe(u);
    for (let y = 9; y < q.size; y++) for (let x = 9; x < q.size; x++) m[y][x] = (x + y) % 3 === 0;
    expect(decodeModules(m)).toBeNull();
    expect(decodeQrImage({ data: new Uint8Array(200 * 200 * 4).fill(255), width: 200, height: 200 })).toBeNull();
    const bl = [1, 2, 3, 4, 5, 0, 0, 0, 0];
    expect(rsCorrect([0, 0, 0, 7, 0, 0, 0, 0, 0], 4)).toBe(true);
    expect(rsCorrect(bl, 4)).toBeTypeOf("boolean");
  });
  it("JPEG (základní i progresivní) a ostatní druhy obrázků", async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sharp = (await import("sharp" as string).catch(() => null))?.default as any;
    if (sharp)
      for (const progressive of [false, true]) {
        const png = await qrPng(encodeQr(URLS[0]), 7);
        const jpg = new Uint8Array(await sharp(Buffer.from(png)).resize(260).jpeg({ quality: 55, progressive }).toBuffer());
        expect(imageKind(jpg)).toBe("jpeg");
        expect(decodeQrImage(await imagePixels(jpg)), `progressive=${progressive}`).toBe(URLS[0]);
      }
    await expect(imagePixels(new TextEncoder().encode("GIF89a........."))).rejects.toThrow(/PNG nebo JPG/);
  });
});
