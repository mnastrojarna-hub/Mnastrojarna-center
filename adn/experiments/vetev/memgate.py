"""Hand-off by whether the memory supports the answer (gap E-20), read from the stored answers of series G4t.  No card.

    python -I memgate.py FOLDER [STUDENT_FILE_STEM]     FOLDER holds g4tdata, g4t_ans_*, g4t_tune_*_read_* (.json or .json.gz)

The small level is the student trained to read the memory (its answers with the memory of the nearest records); the top is
the larger model without memory.  For every probe question four signs by which the level may keep the question:
    close    the closeness of the nearest stored question (known; the gate of series G4)
    support  the student's answer agrees with the answer of at least one of the records it was shown (new)
    stable   the student answers the same with the memory and without it (a known family: agreement of several answers)
    both     the closeness of the nearest record that supports the answer (0 when none does)
Read: how well each sign sorts the student's right answers from the wrong ones, and what a pyramid student -> top saves
at a loss of at most one point of right answers (the threshold chosen on the gate questions, read on the probe questions;
compute counted by weights, the student always runs).  The limits E1-E3 were written before the first run of this
script (docs/15-adn-r-vyzkumna-vetev.md, chapter 10).
"""
import gzip
import json
import os
import re
import string
import sys

import numpy as np

LOSS = 1.0  # points of right answers the pyramid may lose against the top alone


def norm(s):  # as in gpu/g1.py
    s = "".join(c for c in s.lower() if c not in set(string.punctuation))
    return " ".join(w for w in s.split() if w not in ("a", "an", "the"))


def inside(needle, hay):
    return bool(needle) and re.search(rf"(^| ){re.escape(needle)}( |$)", hay) is not None


def right(pred, golds):
    p = norm(pred.split("\n")[0])
    return any(inside(norm(g), p) for g in golds)


def agree(one, other):
    """two answers say the same: one stands inside the other (after the same cleaning as for right answers)"""
    a, b = norm(one.split("\n")[0]), norm(other.split("\n")[0])
    return inside(a, b) or inside(b, a)


def opened(folder, stem):
    path = next(f"{folder}/{stem}{e}" for e in (".json", ".json.gz") if os.path.exists(f"{folder}/{stem}{e}"))
    return json.load(gzip.open(path, "rt") if path.endswith(".gz") else open(path))


def sorts(sign, ok):
    """the chance that a right answer has a higher sign than a wrong one (ties count half): 0.5 = chance, 1 = perfect"""
    good, bad = sign[ok], sign[~ok]
    if not len(good) or not len(bad):
        return float("nan")
    order = np.argsort(np.concatenate([good, bad]), kind="stable")
    values = np.concatenate([good, bad])[order]
    ranks = np.empty(len(values))
    i = 0
    while i < len(values):
        j = i
        while j + 1 < len(values) and values[j + 1] == values[i]:
            j += 1
        ranks[i:j + 1] = (i + j) / 2 + 1
        i = j + 1
    back = np.empty(len(values)); back[order] = ranks
    return float((back[:len(good)].sum() - len(good) * (len(good) + 1) / 2) / (len(good) * len(bad)))


def pyramid(sign, mine, big, gate, probe, cost):
    """the loosest threshold that loses at most LOSS points on the gate questions -> on the probe questions: share kept,
    points lost against the top alone, how many times less compute than the top alone"""
    best = None
    for t in sorted(set(sign[gate]), reverse=True):
        keep = sign[gate] >= t
        if 100 * (big[gate].mean() - np.where(keep, mine[gate], big[gate]).mean()) <= LOSS:
            best = t
    keep = sign[probe] >= best if best is not None else np.zeros(probe.sum(), dtype=bool)
    lost = 100 * (big[probe].mean() - np.where(keep, mine[probe], big[probe]).mean())
    return best, float(keep.mean()), float(lost), 1 / (cost + 1 - float(keep.mean()))


def main(folder, stem=None):
    stems = sorted({f.split(".json")[0] for f in os.listdir(folder) if f.startswith("g4t_")})
    stem = stem or next(s for s in stems if s.startswith("g4t_tune_") and "_read_" in s and s.endswith("_10000"))
    data, student = opened(folder, "g4tdata"), opened(folder, stem)
    teacher = opened(folder, "g4t_ans_" + student["teacher"])
    cost = student["weights"] / teacher["weights"]
    print(f"student {student['model']} ({stem}), top {teacher['model']}; the student costs {cost:.3f} of the top; allowed loss {LOSS} point")
    for s, D in data.items():
        size = student["size"][s]
        at, n = D["sizes"].index(size), len(D["probe"])
        half = sum(x["part"] == "probe" for x in D["probe"])
        probe, gate = np.arange(n) < half, np.arange(n) >= half
        with_memory, plain, top = student["sets"][s]["memory"], student["sets"][s]["plain"], teacher["sets"][s]["probe"]
        mine = np.array([right(r, x["a"]) for r, x in zip(with_memory, D["probe"])])
        big = np.array([right(r, x["a"]) for r, x in zip(top, D["probe"])])
        close, support, both = np.zeros(n), np.zeros(n), np.zeros(n)
        for q in range(n):
            shown = [(teacher["sets"][s]["traffic"][i], sim) for i, sim in D["near"][q][at] if teacher["sets"][s]["traffic"][i].strip()]
            close[q] = D["near"][q][at][0][1]
            agreeing = [sim for reply, sim in shown if agree(with_memory[q], reply)]
            support[q], both[q] = float(bool(agreeing)), max(agreeing, default=0.0)
        stable = np.array([float(agree(a, b)) for a, b in zip(with_memory, plain)])
        signs = {"close": close, "support": support, "stable": stable, "both": both, "support and stable": support * stable,
                 "ceiling (keeps what it has right or the top has wrong)": (mine | ~big).astype(float)}
        print(f"\n{s}: {half} probe and {n - half} gate questions, memory of {size} records; right: student {100 * mine[probe].mean():.1f} %, top {100 * big[probe].mean():.1f} %;"
              f" memory supports the answer at {100 * support[probe].mean():.1f} % of the questions, the student is right at {100 * mine[probe][support[probe] > 0].mean():.1f} % of those"
              f" and at {100 * mine[probe][support[probe] == 0].mean():.1f} % of the rest")
        print(f"  {'sign':56s} sorts    kept   lost   saving")
        for name, sign in signs.items():
            t, kept, lost, saving = pyramid(sign, mine, big, gate, probe, cost)
            print(f"  {name:56s} {sorts(sign[probe], mine[probe]):.3f}  {100 * kept:5.1f} %  {lost:5.2f}  {saving:.2f}x" + ("" if t is not None else "  (no threshold keeps the loss on the gate questions)"))


if __name__ == "__main__":
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    main(*sys.argv[1:3])
