"""Recheck of the numbers in the opponent's review, part 7, from the raw result files of the repository.

    python op7_check.py RESULTS_FOLDER      (adn/experiments/vetev/results)
"""
import glob
import gzip
import json
import sys

import numpy as np

R = sys.argv[1]
rng = np.random.default_rng(0)
load = lambda path: json.load(gzip.open(path, "rt") if path.endswith(".gz") else open(path))
ok = lambda rows, key="ok": np.array([bool(x[key]) for x in rows], float)


def ci(x, n=5000):
    m = x[rng.integers(0, len(x), (n, len(x)))].mean(1)
    return 100 * x.mean(), 100 * np.quantile(m, .025), 100 * np.quantile(m, .975)


# 1. G20: where the gain of the memory of facts arises, and the condition with the right paragraph
g20, q17 = load(f"{R}/g20/w0/g20_t17s.json.gz")["sets"], load(f"{R}/g2/g2_q17.json.gz")["sets"]
a, b = g20["round0"]["nq_dense"], g20["round1"]["nq_dense"]
assert [x["id"] for x in a] == [x["id"] for x in b] == [x["id"] for x in q17["nq_dense"]]
kept = np.array([bool(x["kept"]) for x in b])
for name, pick in (("source paragraph kept in the memory", kept), ("source paragraph removed", ~kept)):
    print(f"G20 nq_dense, {name}: {int(pick.sum())} questions | before {int(ok(a)[pick].sum())} = {100 * ok(a)[pick].mean():.1f} % | after {int(ok(b)[pick].sum())} = {100 * ok(b)[pick].mean():.1f} %")
gain = ok(b) - ok(a)
print(f"G20 nq_dense: net gain {int(gain.sum())} answers, of them {int(gain[kept].sum())} where the source was kept = {100 * gain[kept].sum() / gain.sum():.1f} %")
gold = [ok(g20["round0"]["nq_gold"]), ok(g20["round1"]["nq_gold"]), ok(q17["nq_gold"])]
print("G20 nq_gold (the right paragraph given): coarse before %.2f %% | coarse after %.2f %% | exact twin untrained %.2f %% | after minus exact %+.2f [%+.2f, %+.2f]" % (
    *[100 * g.mean() for g in gold], *ci(gold[1] - gold[2])))
print("G20: with the searcher %.1f %% against the right paragraph %.1f %% -> %.1f points" % (100 * ok(b).mean(), 100 * gold[1].mean(), 100 * (gold[1].mean() - ok(b).mean())))
for cond in ("nq_dense", "hotpot_given"):
    w = lambda rows: float(np.mean([len(x["reply"].split()) for x in rows]))
    print(f"G20 {cond}, words in a stored reply: coarse before {w(g20['round0'][cond]):.2f} | after {w(g20['round1'][cond]):.2f} | exact twin {w(q17[cond]):.2f}")

# 2. G19c: the 819 fresh problems of the pair with 4 billion weights
OLD = 500
c = {n: load(f"{R}/g19c/w0/g19c_{n}.json.gz") for n in ("q4", "t4")}
rows = {n: c[n]["sets"]["plain"][OLD:] for n in c}
print("G19c row keys:", sorted(rows["q4"][0])[:14])
cut, whole = {n: ok(rows[n], "ok_cut") for n in c}, {n: ok(rows[n]) for n in c}
for n in ("q4", "t4"):
    print(f"G19c {n} fresh {len(rows[n])}: old cap {int(cut[n].sum())} = {100 * cut[n].mean():.2f} % | whole {int(whole[n].sum())} = {100 * whole[n].mean():.2f} % | gain {int(whole[n].sum() - cut[n].sum())}")
closed = (whole["t4"] - cut["t4"]) - (whole["q4"] - cut["q4"])
gap = cut["q4"] - cut["t4"]
print(f"G19c: the gap of {int(gap.sum())} problems shrank by {int(closed.sum())} = {100 * closed.sum() / gap.sum():.1f} % of it")
print("G19c: shrink minus half of the old gap: %+.2f points [%+.2f, %+.2f]  (above zero = more than half removed)" % ci(closed - 0.5 * gap))
for n in ("q4", "t4"):
    r0 = rows[n][0]
    keys = [k for k in r0 if "piece" in k or "stop" in k or "wrote" in k or "read" in k or "ended" in k]
    print(f"G19c {n}: fields about length: " + " | ".join(f"{k} mean {np.mean([float(x[k]) for x in rows[n]]):.2f}" for k in keys if isinstance(r0[k], (int, float, bool))))

# 3. G19t: the side step of chapter 31.7 (first 500 problems; asked without the memory)
g19 = load(f"{R}/g19/g19_q17.json") if glob.glob(f"{R}/g19/g19_q17.json") else None
for path in sorted(glob.glob(f"{R}/g19/g19_*17*.json")) + sorted(glob.glob(f"{R}/g19t/w0/g19t_t17[mp].json")):
    r = load(path)
    sets = r["sets"]
    line = []
    for key, val in sets.items():
        if isinstance(val, dict):
            line += [f"{key}.{k} {100 * ok(v).mean():.1f}" for k, v in val.items() if isinstance(v, list) and v and "ok" in v[0]]
        elif isinstance(val, list) and val and "ok" in val[0]:
            line.append(f"{key} {100 * ok(val).mean():.1f}")
    print("G19t", path.split("/")[-1], "|", " | ".join(line)[:230])
for log in sorted(glob.glob(f"{R}/g19t/w0/train_q17[mp].log")):
    print("G19t", log.split("/")[-1], "|", " | ".join(l.strip()[:90] for l in open(log, errors="replace") if "asked" in l)[:300])

# 4. G17: the runs the opponent names
for name in ("p_d32_w0_b3", "e_d32_k16_w0_b3", "s_d32_k16_w0_b4", "zp_d32_w0_b4", "ze_d32_k16_w0_b3"):
    r = load(f"{R}/g17/w0/{name}.json")
    keys = [k for k in r if "mb" in k.lower() or "megab" in k.lower() or k in ("one", "one_step", "step1", "right", "apart")]
    print("G17", name, "|", {k: (round(r[k], 4) if isinstance(r[k], float) else r[k]) for k in list(r)[:40] if not isinstance(r[k], (list, dict))})
print("G17 blocks present:", {p: sorted(x.split("_b")[-1][0] for x in glob.glob(f"{R}/g17/w0/{p}_b*.json")) for p in ("e_d32_k16_w0", "s_d32_k16_w0", "p_d32_w0")})

# 5. two witnesses, 1-bit reader
v = load(f"{R}/g18/cpu2/v64b16.json")
print("witnesses top keys:", [k for k in v if "wit" in k][:12])
for key in ("wit_held", "wit_two_held"):
    if key in v and isinstance(v[key], dict):
        cells = v[key].get("by_cell", [])
        print(key, {k: (round(x, 4) if isinstance(x, float) else x) for k, x in v[key].items() if not isinstance(x, (list, dict))}, "| groups:", len(cells))
