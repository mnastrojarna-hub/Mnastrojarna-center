/** UI26-02: sada ikon B (Ilustrace) – barevné kresby 48 × 48 z icons-b.data.ts. Formát vrstev popisuje scripts/cad-icons/b-style.mjs. */
import { memo, useId } from "react";
import { registerIconSet, type IconRequest } from "./icon-set";
import { B_COLORS, B_LINES, ICONS_B } from "./icons-b.data";

type Layer = { d: string; clip?: string; fill?: string; line?: boolean; stroke?: string; w?: string; dash?: string };
const cache = new Map<string, Layer[]>();
function layers(name: string): Layer[] {
  const old = cache.get(name);
  if (old) return old;
  const l = ICONS_B[name].split("|").map((src): Layer => {
    let s = src;
    let clip: string | undefined;
    if (s[0] === "^") {
      const e = s.indexOf("^", 1);
      clip = s.slice(1, e);
      s = s.slice(e + 1);
    }
    const sp = s.indexOf(" ");
    const h = s.slice(0, sp);
    const d = s.slice(sp + 1);
    if (h[0] === "-") {
      const [w, dash] = h.slice(2).split("/");
      return { d, stroke: B_LINES[h[1]], w, dash: dash?.replace(/_/g, " ") };
    }
    const low = h.toLowerCase();
    return { d, clip, fill: B_COLORS[low], line: h === low };
  });
  cache.set(name, l);
  return l;
}

/** přímé použití mimo CAD (stránky webu): kresba bez sady a bez skriptu v prohlížeči */
export const IconB = memo(function IconB({ name, className }: { name: string; className: string }) {
  const uid = useId();
  return (
    <svg viewBox="0 0 48 48" className={className} data-icon={name} data-icon-set="b" aria-hidden>
      {layers(name).map((l, i) =>
        l.stroke ? (
          <path key={i} d={l.d} fill="none" stroke={l.stroke} strokeWidth={l.w} strokeDasharray={l.dash} strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <g key={i}>
            {l.clip && (
              <clipPath id={`${uid}${i}`}>
                <path d={l.clip} />
              </clipPath>
            )}
            <path d={l.d} fill={l.fill} {...(l.line ? { stroke: "var(--i-ink)", strokeWidth: 1.5, strokeLinejoin: "round" as const } : {})} clipPath={l.clip ? `url(#${uid}${i})` : undefined} />
          </g>
        ),
      )}
    </svg>
  );
});

export const hasIconB = (name: string) => Object.hasOwn(ICONS_B, name);

/** `simple(name)` = drobná ikona (do 20 px) má v čárové sadě čitelnější předlohu, vezme se ta. */
export const registerIconsB = (simple: (name: string) => boolean) =>
  registerIconSet({ id: "b", draw: ({ name, className, small }: IconRequest) => (hasIconB(name) && !(small && simple(name)) ? <IconB name={name} className={className} /> : null) });
