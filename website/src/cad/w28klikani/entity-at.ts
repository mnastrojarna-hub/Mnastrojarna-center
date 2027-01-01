/**
 * MO28-109: `body.faces[i]` vypíše při každém dotazu všechny plochy tělesa znovu. Seznam ploch a hran pro vazbu Ozubená kola se ptá
 * na každou plochu a hranu zvlášť, takže u kuželového kola (1156 ploch, 2694 hran) stál 50 s práce jádra místo desetin sekundy.
 * Seznam se proto drží pro několik posledních těles; s tělesem zaniká (slabý odkaz).
 */
type Body<F, E> = { readonly faces: F[]; readonly edges: E[] };
type Lists = { faces?: unknown[]; edges?: unknown[] };

const KEEP = 4;
const lists = new Map<WeakRef<object>, Lists>();

function of(body: object): Lists {
  for (const [ref, l] of lists) {
    const b = ref.deref();
    if (b === body) return l;
    if (!b) lists.delete(ref);
  }
  const l: Lists = {};
  lists.set(new WeakRef(body), l);
  while (lists.size > KEEP) lists.delete(lists.keys().next().value!);
  return l;
}

export const faceAt = <F, E>(body: Body<F, E>, i: number): F | undefined => ((of(body).faces ??= body.faces) as F[])[i];
export const edgeAt = <F, E>(body: Body<F, E>, i: number): E | undefined => ((of(body).edges ??= body.edges) as E[])[i];
