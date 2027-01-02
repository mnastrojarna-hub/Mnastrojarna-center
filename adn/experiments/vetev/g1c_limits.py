"""The limits C1-C6 of the series G1c (facts held in the weights, or deriving?) read from the finished runs.

    python -I g1c_limits.py FOLDER [FOLDER ...]      folders with the files NAME.json of the runs (all three draws)

The limits were written before the first run (docs/15-adn-r-vyzkumna-vetev.md, chapter 13); this script only reads them.
Names of runs: r_nTHINGS_dWIDTH_wDRAW (no memory, facts first and then the usual mix), m_... (with the memory),
s_... (no memory, everything from the first step).  Main number: given_one_apart = the share derived right at pairs
(thing, rule) kept apart from the training, when the right properties are handed in.
"""
import glob
import json
import os
import re
import sys

MAIN = "given_one_apart"


def load(folders):
    runs = {}
    for folder in folders:
        for path in glob.glob(os.path.join(folder, "*.json")):
            m = re.fullmatch(r"([rms])_n(\d+)_d(\d+)_w(\d+)\.json", os.path.basename(path))
            if m:
                runs[m.group(1), int(m.group(2)), int(m.group(3)), int(m.group(4))] = json.load(open(path))
    return runs


def settled(run):
    """C5: the main number moved by less than 2 points between the last two points of the learning curve"""
    points = [100 * p[MAIN] for p in run.get("curve", []) if MAIN in p]
    return len(points) >= 2 and abs(points[-1] - points[-2]) < 2


def cell(run):
    if run is None:
        return "   -   "
    return f"{run[MAIN]:5.1f}{' ' if settled(run) else '*'}{'' if run['right_fact'] >= 90 else '!'}"


def drop(runs, d, w):
    """C2 / C3: the fall of the main number of the network without the memory between 2 000 things and the largest
    number of things at which it still knows at least 90 % of the facts (C4) -> the fall, that number, are both settled"""
    first = runs.get(("r", 2000, d, w))
    held = [n for (kind, n, dd, ww), r in runs.items() if kind == "r" and dd == d and ww == w and n > 2000 and r["right_fact"] >= 90]
    if first is None or first["right_fact"] < 90 or not held:
        return None
    last = runs["r", max(held), d, w]
    return first[MAIN] - last[MAIN], max(held), settled(first) and settled(last)


def two_of_three(won, lost):
    """a limit that must hold in at least two draws of three: decided as soon as two draws agree"""
    return True if won >= 2 else False if lost >= 2 else None


def verdict(ok, valid=True):
    return "no result yet" if ok is None else ("met" if ok else "NOT met") + ("" if valid else "  (NOT SETTLED: by C5 no verdict)")


def main(folders):
    runs = load(folders)
    loads = sorted({n for _, n, _, _ in runs})
    widths = sorted({d for _, _, d, _ in runs})
    draws = sorted({w for _, _, _, w in runs})
    print(f"{len(runs)} runs; things {loads}; widths {widths}; draws {draws}")
    print(f"the share derived right with the right properties handed in ({MAIN}), per cent;  * = not settled (C5),  ! = knows under 90 % of the facts (C4)")
    for d in widths:
        for kind, label in (("r", "no memory"), ("m", "memory"), ("s", "no memory, all at once")):
            for w in draws:
                row = [cell(runs.get((kind, n, d, w))) for n in loads]
                if any(c.strip() != "-" for c in row):
                    print(f"  width {d:3d}  {label:22s} draw {w}: " + "  ".join(f"{n:>6d}: {c}" for n, c in zip(loads, row)))
    say = lambda name, text: print(f"{name}: {text}")

    # C1: at 60 000 things and the width 128 the network with the memory is at least 10 points above the one without; 2 draws of 3
    top, wide = max(loads), max(widths)
    pairs = [(runs.get(("m", top, wide, w)), runs.get(("r", top, wide, w))) for w in draws]
    have = [(m, r) for m, r in pairs if m and r]
    won = sum(m[MAIN] - r[MAIN] >= 10 for m, r in have)
    say("C1 (the gap is in the deriving itself)", verdict(two_of_three(won, len(have) - won), all(settled(m) and settled(r) for m, r in have))
        + "  " + ", ".join(f"draw {w}: {m[MAIN]:.1f} against {r[MAIN]:.1f}" for w, (m, r) in zip(draws, pairs) if m and r))

    # C2: at the width 64 the network without the memory falls by at least 15 points; with the memory it moves by at most 5 points
    falls = {(d, w): drop(runs, d, w) for d in widths for w in draws}
    small = min(widths)
    got = [(w, falls[small, w]) for w in draws if falls[small, w]]
    moves = [(w, abs(runs["m", 2000, small, w][MAIN] - runs["m", top, small, w][MAIN])) for w in draws if ("m", 2000, small, w) in runs and ("m", top, small, w) in runs]
    ok = None if not got or not moves else all(f[0] >= 15 for _, f in got) and all(m <= 5 for _, m in moves)
    say(f"C2 (the more facts in the weights, the worse the deriving; width {small})", verdict(ok, all(f[2] for _, f in got))
        + "  falls " + ", ".join(f"draw {w}: {f[0]:.1f} points (2 000 -> {f[1]} things)" for w, f in got) + "; with the memory it moves by " + ", ".join(f"{m:.1f}" for _, m in moves))

    # C3: at the width 128 the fall is at most half of the fall at the width 64
    both = [(w, falls[small, w], falls[wide, w]) for w in draws if falls[small, w] and falls[wide, w]] if wide != small else []
    ok = None if not both else all(b[0] <= a[0] / 2 for _, a, b in both)
    say(f"C3 (a larger network makes the fall smaller; width {wide} against {small})", verdict(ok, all(a[2] and b[2] for _, a, b in both))
        + "  " + ", ".join(f"draw {w}: {b[0]:.1f} (to {b[1]} things) against {a[0]:.1f} (to {a[1]} things)" for w, a, b in both))

    # C4, C5: how many runs are valid
    plain = [r for (kind, *_), r in runs.items() if kind == "r"]
    say("C4 (the network really holds the facts)", f"{sum(r['right_fact'] >= 90 for r in plain)} of {len(plain)} runs without the memory know at least 90 % of the facts")
    say("C5 (the training has settled)", f"{sum(settled(r) for r in plain)} of {len(plain)} runs without the memory, {sum(settled(r) for (k, *_), r in runs.items() if k == 'm')} of {sum(k == 'm' for k, *_ in runs)} with the memory")

    # C6: the network with the memory, width 128, 60 000 things: the second step alone at least 80 %; 2 draws of 3
    have = [(w, runs["m", top, wide, w]) for w in draws if ("m", top, wide, w) in runs]
    won = sum(r["step2_two_apart"] >= 80 for _, r in have)
    say("C6 (two steps fail at the chaining, not at the second step)", verdict(two_of_three(won, len(have) - won))
        + "  " + ", ".join(f"draw {w}: {r['step2_two_apart']:.1f}" for w, r in have))


if __name__ == "__main__":
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    main(sys.argv[1:])
