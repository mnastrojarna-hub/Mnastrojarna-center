/** LT28-07 – kontrola popisu draku před stavbou: co nejde postavit bez průniku nebo bez domyšlení, se odmítne s radou. */
import { tr } from "../i18n";
import { cutAt, nameOf, planform, ringAt, spanOf, stations, type Craft, type SurfKind } from "./craft";
import { podFlow } from "./outfit";
import { capAt, ribPts, rootOf, sparCos } from "./box";
import { fixedKind, hingeOf, pieces, rootReach } from "./solids";

export const surfName = (k: SurfKind): string => ({ wing: tr("křídlo"), htail: tr("vodorovná ocasní plocha"), vtail: tr("svislá ocasní plocha") })[k];

export function checkCraft(c: Craft): void {
  const bad = (t: string): never => {
    throw new Error(tr("drak: {0}", t));
  };
  if (!c.surfs.length && !c.body) bad(tr("není co stavět; zadej trup nebo křídlo, nebo jen: drak"));
  for (const f of c.surfs) {
    const n = surfName(f.kind);
    if (!f.segs.length) bad(tr("{0} nemá žádný úsek; přidej třeba: úsek 5 m hloubka 1,2 m šíp 20", n));
    const sts = stations(c, f);
    const min = Math.min(...sts.map((s) => s.chord));
    if (f.skin * 12 > min) bad(tr("{0}: stěna {1} mm je na tětivu {2} mm moc silná", n, f.skin, Math.round(min)));
    if (planform(c, f).ar > 60) bad(tr("{0}: štíhlost nad 60; zkontroluj jednotky (bez jednotky jsou to mm)", n));
    // u kořene musí zbýt aspoň kus plochy mezi trupem a prvním kormidlem
    const reach = rootReach(c, f);
    const first = pieces(c, f)[0];
    const need = reach + (3 * f.skin + 20) / spanOf(f);
    if (reach > 0 && reach + f.skin / spanOf(f) > first.s1 / spanOf(f)) bad(need < 0.9 ? tr("{0}: trup sahá u kořene až do {1} % její délky; začni kormidlo aspoň na {2} % nebo posuň plochu dál od trupu", n, (reach * 100).toFixed(0), Math.ceil(need * 100)) : tr("{0}: je skoro celá uvnitř trupu; posuň ji dozadu nebo dál od osy trupu", n));
  }
  if (c.engines) {
    const on = c.pods.filter((p) => p.engine > 0 || p.asm);
    if (!on.length) bad(tr("motory nemají gondolu; přidej: gondola \"M\" v 20 m 9,6 m -3,5 m průměr 3,7 m délka 5,6 m motor 7,5 t"));
    // sestava motoru se změří až při stavbě
    for (const p of on) if ((!p.asm || p.real) && podFlow(p) < c.engines.flow) bad(tr("dmychadlem gondoly „{0}“ projde nejvýš asi {1} kg/s, motor potřebuje {2}; zvětši průměr gondoly aspoň na {3} m", p.id, Math.floor(podFlow(p)), c.engines.flow, (Math.ceil((p.d / 100) * Math.sqrt(c.engines.flow / podFlow(p))) / 10).toFixed(1)));
  }
  for (const f of c.surfs) {
    if (!f.box) continue;
    const [sts, L, r] = [stations(c, f), spanOf(f), rootOf(c, f)];
    // zadní pásnice musí zůstat v pevné části před klapkou a profil ji musí pobrat
    for (const p of pieces(c, f)) for (const s of [p.s0, p.s1]) {
      if (s < r) continue;
      const q = cutAt(sts, s, p.seg);
      const t = (s - r) / (L - r);
      const x = f.box.rear / 100;
      const back = x + capAt(f, t)[0] / sparCos(q, x) / 2 / q.chord;
      const free = (fixedKind(p)(q) as { to: number }).to - (3 * f.skin + 10) / q.chord;
      if (back > free) bad(tr("zadní nosník s pásnicí zasahuje na {0} % délky křídla do místa pro klapku; posuň ho nejvýš na {1} % hloubky", ((100 * s) / L).toFixed(0), String(Math.floor(100 * (x - back + free)))));
      ribPts(q, f, t);
    }
  }
  for (const x of c.ctrls) {
    const f = c.surfs.find((s) => s.kind === x.on);
    if (!f) {
      bad(tr("„{0}“ nemá plochu, na které by byla: chybí {1}", nameOf(x.id), surfName(x.on)));
      return;
    }
    const L = spanOf(f);
    const sts = stations(c, f);
    const [a, b] = [(x.from / 100) * L, (x.to / 100) * L];
    const kink = sts.slice(1, -1).find((s) => s.s > a + 1 && s.s < b - 1);
    if (kink) bad(tr("„{0}“ přechází přes zlom plochy v {1} % délky a osa by nebyla rovná; rozděl ji na dvě", nameOf(x.id), ((kink.s / L) * 100).toFixed(1)));
    if (b - a < 4 * hingeOf(c, x).gap) bad(tr("„{0}“ je moc krátká: na mezery kolem krajní výchylky by nezbylo místo", nameOf(x.id)));
    const other = c.ctrls.find((y) => y !== x && y.on === x.on && y.from < x.to - 1e-6 && y.to > x.from + 1e-6);
    if (other) bad(tr("„{0}“ a „{1}“ se na ploše překrývají", nameOf(x.id), nameOf(other.id)));
    if (c.body) {
      // konec pohyblivé části uvnitř trupu by se s ním křížil
      const h = hingeOf(c, x);
      const q = cutAt(sts, a + h.gap);
      let need = 0;
      for (const t of [0, 0.5, 1]) {
        const px = h.a[0] + t * q.chord * (x.depth / 100);
        const r = ringAt(c.body, px);
        if (px > c.body.rings[c.body.rings.length - 1].x) continue;
        if (x.on === "vtail") need = Math.max(need, r.z + r.h / 2 - f.at[2]);
        else {
          const dz = Math.min(1, Math.abs(q.le[2] - r.z) / (r.h / 2));
          need = Math.max(need, (r.w / 2) * Math.sqrt(1 - dz * dz) - f.at[1]);
        }
      }
      if (a + h.gap < need + 40) bad(tr("„{0}“ začíná uvnitř trupu; posuň začátek aspoň na {1} % délky", nameOf(x.id), Math.ceil((((need + 40 - h.gap) / L) * 1000 + 1)) / 10));
    }
  }
}
