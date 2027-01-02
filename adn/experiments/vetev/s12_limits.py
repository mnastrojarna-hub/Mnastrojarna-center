"""S12: limits T0 to T3 from the three tables of the certainty-cap runs (and the stored tables of 1 Jan for T0)."""
import sys
import pandas as pd

new, old = sys.argv[1], sys.argv[2]
A, B, C, D = "false_among_likely", "wrong", "right", "true_records_deleted_so_far"
runs = pd.concat([pd.read_csv(f"{new}/s12_jp_{k}.csv").assign(seed=k) for k in range(3)])
runs = runs[(runs.evaluators == 2) & (runs.error == 0.1) & (runs.teach == 0.0)]
last = runs[runs["round"] == 8]
print("runs at round 8:", len(last), "(expected 24)")
worst = 0.0
for k in range(3):
    o = pd.read_csv(f"{old}/e1_life3_jp_{k}.csv"); o = o[(o.evaluators == 2) & (o.error == 0.1) & (o.teach == 0.0) & (o["round"] == 8)]
    for _, r in last[(last.seed == k) & last.cap.isin([0.97, 1.0])].iterrows():
        q = o[(o.together == r.together) & (o.stubborn == r.stubborn) & (o.cap == r.cap)]
        if len(q) != 1:
            print("T0: no stored row for", k, r.together, r.cap); continue
        worst = max(worst, *[abs(float(q.iloc[0][c]) - float(r[c])) for c in (A, B, C)])
print(f"T0  {'met' if worst <= 1.0 else 'NOT met'}: largest difference from the stored tables {worst:.2f} points (limit 1.0)")
for hard, label in ((0.5, "HARD (together 0.5, stubborn 0.5)"), (0.0, "EASY (independent evaluators)")):
    print(label)
    t = last[last.together == hard]
    for cap in (0.9, 0.97, 0.99, 1.0):
        x = t[t.cap == cap].sort_values("seed"); r5 = runs[(runs.together == hard) & (runs.cap == cap) & (runs["round"] == 5)].sort_values("seed")
        print(f"  cap {cap:<4}: false among likely {x[A].mean():5.2f} ({' '.join(f'{v:.1f}' for v in x[A])}) | wrong {x[B].mean():5.2f} | right {x[C].mean():5.2f} ({' '.join(f'{v:.1f}' for v in x[C])}) | deleted {x[D].mean():5.0f} | round 5 to 8: {r5[A].mean():.1f} -> {x[A].mean():.1f}")
def col(hard, cap, c): return last[(last.together == hard) & (last.cap == cap)].sort_values("seed")[c].to_numpy()
caps = (0.9, 0.97, 0.99)
best = min(caps, key=lambda c: col(0.5, c, A).mean())
gain = col(0.5, 1.0, A) - col(0.5, best, A)
print(f"T1  {'met' if (gain > 0).all() and gain.mean() >= 5 else 'NOT met'}: best cap {best}: no cap minus best, false among likely {gain.mean():+.2f} points ({' '.join(f'{v:+.1f}' for v in gain)}) (limit: lower in all three draws and at least 5 on average)")
winner = None
for c in caps:
    others = [o for o in caps if o != c]
    if all((col(0.5, c, A) < col(0.5, o, A)).all() for o in others) and all(col(0.5, c, C).mean() >= col(0.5, o, C).mean() - 1.0 for o in others):
        winner = c
print("T2 ", f"met: cap {winner} is lower than both others in all three draws" if winner else "NOT met: no value of 0.90 / 0.97 / 0.99 beats both others in all three draws -> 'this world did not decide between 90 and 99 %; 97 % stays a chosen value'")
ok = True
for c in caps:
    dc, da = col(0.0, c, C).mean() - col(0.0, 1.0, C).mean(), col(0.0, c, A).mean() - col(0.0, 1.0, A).mean()
    ok &= dc >= -1.0 and da <= 0.5
    print(f"    easy, cap {c}: right {dc:+.2f}, false among likely {da:+.2f} against no cap")
print(f"T3  {'met' if ok else 'NOT met'} (limit: right at most 1 point lower, false among likely at most 0.5 point higher)")

# look without a limit (opponent, part 7): the cost over the whole run, not only the final state
print("OVER THE WHOLE RUN (sum of the eight rounds, mean of the draws; points of answers)")
seeds = sorted(runs.seed.unique())
for hard, label in ((0.5, "hard"), (0.0, "easy")):
    for cap in (0.9, 0.97, 0.99, 1.0):
        t = runs[(runs.together == hard) & (runs.cap == cap)]
        wrong = [t[t.seed == k][B].sum() for k in seeds]
        right = [t[t.seed == k][C].sum() for k in seeds]
        false = [t[t.seed == k][A].mean() for k in seeds]
        print(f"  {label}, cap {cap:<4}: wrong answers summed {sum(wrong) / len(wrong):6.1f} | right summed {sum(right) / len(right):6.1f} | false among likely, mean of rounds {sum(false) / len(false):5.2f}")
