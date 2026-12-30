/** Vlna 28, SI28-02 – graf tlakové ztráty podle průtoku s vyznačeným provozním bodem (okno i soubor SVG). */
import { tr } from "../i18n";
import { chartSvg } from "./chart";
import type { PipeIn, PipeOut } from "./flow";
import { bar, lpm } from "./text";

export const curveChart = (r: PipeOut, c: PipeIn, size: { width?: number; height?: number } = {}): string =>
  chartSvg({
    ...size,
    x: r.fluid.R ? tr("průtok při stavu na vstupu [l/min]") : tr("průtok [l/min]"),
    y: tr("ztráta [bar]"),
    zero: true,
    series: [{ color: "#1F6FB2", pts: r.curve.map(([q, p]) => [q * 60_000, p / 1e5]) }],
    mark: { x: r.q * 60_000, y: r.loss / 1e5, text: `${lpm(r.q)} · ${bar(r.loss)}` },
    ...(c.allow !== undefined ? { line: { y: c.allow / 1e5, text: tr("dovoleno {0}", bar(c.allow)) } } : {}),
  });
