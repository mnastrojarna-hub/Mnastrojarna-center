"""A look without limits at the pyramid by subject (series G13): where does the 14B level keep questions, and what is the
ceiling of the small levels by subject.  python -I g13_subjects.py CODE_DIR CARD_FOLDER RECORDS_FOLDER"""
import sys, numpy as np
sys.path.insert(0, sys.argv[1])
import pyramid_trained as P
from pyramid_records import ALLOWED, GROUP_OF, SIZES, fit, run, price
folder, records = sys.argv[2], sys.argv[3]
q = P.read(f"{folder}/g13_questions.json")
Z = np.load(f"{records}/110B.npz")
where, _ = P.pair(q, Z["subject"], Z["text"])
n = len(Z["ok"]); have = np.zeros(n, bool); have[where[where >= 0]] = True
L, _ = P.levels_of(folder, len(where)); mine = np.flatnonzero(where >= 0)
def placed(v, fill=0.0):
    out = np.full(n, fill, np.float32); out[where[mine]] = np.asarray(v, np.float32)[mine]; return out
rng = np.random.default_rng(0); dev = np.zeros(n, bool); dev[rng.permutation(n)[: n // 2]] = True
test, dev = ~dev & have, dev & have
subject, top_ok = Z["subject"], Z["ok"].astype(bool)
subs = sorted(set(subject[test]))
order = sorted((float(top_ok[dev & (subject == s)].mean()), s) for s in subs if (dev & (subject == s)).any())  # hard ... easy by the top on the other half
fifth = max(1, len(order) // 5); hard, easy = [s for _, s in order[:fifth]], [s for _, s in order[-fifth:]]
def share(mask, group): return 100 * float(np.mean([mask[test & (subject == s)].mean() for s in group]))
print(f"subjects {len(order)}; a fifth = {fifth}; the top is right in the hardest fifth {share(top_ok, hard):.1f} %, in the easiest {share(top_ok, easy):.1f} %")
names = [m for m in L if P.OURS[m] < 110]
for arm in ("plain", "tuned_sign"):
    ok = np.stack([placed(L[m][arm][0]).astype(bool) for m in names] + [top_ok])
    sure = np.stack([placed(L[m][arm][1], -np.inf) for m in names] + [np.zeros(n, np.float32)])
    cost = [P.OURS[m] for m in names] + [110.0]; top = len(names)
    # the ceiling of the small levels: some level up to 7B is right and the top is right too
    small = [k for k, m in enumerate(names) if P.OURS[m] <= 7]
    could = ok[small].any(0) & top_ok
    any_level = ok[:top].any(0) & top_ok
    print(f"[{arm}] ceiling: questions a level up to 7B could settle (right there and at the top): hardest fifth {share(could, hard):.1f} %, easiest fifth {share(could, easy):.1f} %, all {100*could[test].mean():.1f} %;  any level under the top: {share(any_level, hard):.1f} / {share(any_level, easy):.1f} %")
    for lvn in (["14B"], ["7B", "14B"], ["4B", "7B", "14B"], names):
        lv = [names.index(m) for m in lvn] + [top]
        limits = fit(lv, sure, ok, cost, dev, ALLOWED[0], 0)[0]
        take = np.full(n, len(lv) - 1); take[test] = run(lv, limits, sure[:, test])
        kept, sm = take < len(lv) - 1, np.isin(take, [k for k, m in enumerate(lvn) if P.OURS[m] <= 7])
        right = np.stack([ok[m] for m in lv])[take, np.arange(n)]
        def saving(group):
            m = test & np.isin(subject, group); return 110.0 / float(np.cumsum([cost[i] for i in lv])[take[m]].mean())
        def lost(group):
            m = test & np.isin(subject, group); return 100 * (float(top_ok[m].mean()) - float(right[m].mean()))
        print(f"  levels {' '.join(lvn):18s} kept below the top: hardest fifth {share(kept, hard):5.1f} %, easiest {share(kept, easy):5.1f} %, all {100*kept[test].mean():5.1f} % | by levels up to 7B: {share(sm, hard):4.1f} / {share(sm, easy):4.1f} % | saving hardest {saving(hard):.2f}x (lost {lost(hard):+.1f}), easiest {saving(easy):.2f}x (lost {lost(easy):+.1f}), all {saving(subs):.2f}x (lost {lost(subs):+.1f})")
    if arm == "tuned_sign":
        lv = [names.index("14B"), top]; limits = fit(lv, sure, ok, cost, dev, ALLOWED[0], 0)[0]
        take = np.full(n, 1); take[test] = run(lv, limits, sure[:, test]); kept = take < 1
        groups = {}
        for s in subs: groups.setdefault(GROUP_OF.get(s, "other"), []).append(s)
        print("  by group of subjects (pair 14B -> 110B, taught sign): " + "; ".join(f"{g}: kept {100*float(kept[test & np.isin(subject, ss)].mean()):.0f} %, top right {100*float(top_ok[test & np.isin(subject, ss)].mean()):.0f} %" for g, ss in sorted(groups.items())))
        per = sorted((100 * float(kept[test & (subject == s)].mean()), s) for s in subs)
        print("  subjects where the 14B level keeps least: " + ", ".join(f"{s} {v:.0f} %" for v, s in per[:5]) + " | most: " + ", ".join(f"{s} {v:.0f} %" for v, s in per[-5:]))
