/**
 * Vlna 26 (N22-09): díl v místní orientaci. Díl vymodelovaný rovně a pak posunutý / otočený na místo v sestavě se vrátí do
 * vlastních souřadnic vynecháním těchto prvků z konce historie („strip“). Díl, který šikmo přímo vznikl (import, šikmá skica),
 * dostane na konec historie otočení každého tělesa kolem X, pak Y, pak Z [°].
 */
import { apply3, mul3, type Mat3 } from "../assembly";
import { bodiesAt } from "../bodies";
import { tr } from "../i18n";
import { uid, type CadDoc, type CopyOrigin, type Feature, type Vec3 } from "../types";

type Turn = NonNullable<CopyOrigin["turn"]>;
const AX = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] } as const;
function about(axis: "X" | "Y" | "Z", deg: number): Mat3 {
  const [x, y, z] = AX[axis];
  const a = (deg * Math.PI) / 180;
  const [s, k] = [Math.sin(a), 1 - Math.cos(a)];
  return [1 - k * (y * y + z * z), x * y * k - z * s, x * z * k + y * s, x * y * k + z * s, 1 - k * (x * x + z * z), y * z * k - x * s, x * z * k - y * s, y * z * k + x * s, 1 - k * (x * x + y * y)];
}

/** posuny a otočení na konci historie jednotělesového dílu: kolik jich je a kam díl přenesly (x_model = R·x_vlastní + p); null = žádné */
export function tailPose(d: CadDoc): { n: number; R: Mat3; p: Vec3 } | null {
  if (d.configs?.length || bodiesAt(d).names.length !== 1) return null;
  const bound = Object.keys(d.bindings ?? {});
  let n = 0;
  for (let i = d.features.length - 1; i > 0; i--, n++) {
    const f = d.features[i] as Feature & { suppressed?: boolean };
    if (f.type !== "transform" || f.suppressed || f.scale !== 1 || f.translateRef || f.centerRef || f.rotateAxisDef || bound.some((k) => k.startsWith(`${f.id}:`))) break;
  }
  if (!n) return null;
  let R: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  let p: Vec3 = [0, 0, 0];
  for (const f of d.features.slice(-n)) {
    if (f.type !== "transform") continue;
    const Q = about(f.rotateAxis as "X", f.rotateAngle);
    R = mul3(Q, R);
    p = apply3(Q, p).map((x, i) => x + f.translate[i]) as Vec3;
  }
  return { n, R, p };
}

export function turned(d: CadDoc, turn: Turn | undefined): CadDoc {
  if (!turn) return d;
  if (turn === "strip") {
    const t = tailPose(d);
    return t ? { ...d, features: d.features.slice(0, -t.n) } : d;
  }
  const st = bodiesAt(d);
  const names = st.started ? st.names : [];
  const feats = names.flatMap((b) =>
    turn.flatMap((a, i): Feature[] => (Math.abs(a) < 1e-9 ? [] : [{ id: uid(), name: tr("Místní orientace {0}", "XYZ"[i]), type: "transform", translate: [0, 0, 0], rotateAxis: "XYZ"[i] as "X" | "Y" | "Z", rotateAngle: a, scale: 1, ...(names.length > 1 ? { body: b } : {}) }])),
  );
  return { ...d, features: [...d.features, ...feats] };
}
