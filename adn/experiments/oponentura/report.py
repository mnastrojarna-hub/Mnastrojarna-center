"""Prints the tables used in adn/docs/12-oponentura-adn-r-r01-r18.md and 13-adn-r-smer-a-pokusy.md from results/."""

import collections, csv, json, statistics as st
from pathlib import Path

R = Path(__file__).parent / "results"


def runs(name):
    out = {}
    for line in (R / name).read_text().splitlines():
        if line.startswith("R09DATA"):
            d = json.loads(line.split(" ", 1)[1])
            out[d["model"], d["seed"]] = d
    return out


def table(name, models, pairs):
    rows = runs(name)
    seeds = sorted({s for _, s in rows})
    print(f"\n== {name}  (test BPB per seed {seeds}, mean)")
    for m in models:
        have = [s for s in seeds if (m, s) in rows]
        b = [rows[m, s]["bpb"] for s in have]
        print(f"{m:6} {rows[m, have[0]]['params']:>9}  " + "  ".join(f"{x:.4f}" for x in b) + f"   mean {st.mean(b):.4f}  (n={len(b)})")
    print("relative difference in % (first / second - 1), per seed, mean")
    for a, b in pairs:
        both = [s for s in seeds if (a, s) in rows and (b, s) in rows]
        if both:
            x = [100 * (rows[a, s]["bpb"] / rows[b, s]["bpb"] - 1) for s in both]
            print(f"{a:6} vs {b:6} " + " ".join(f"{v:+.2f}" for v in x) + f"   mean {st.mean(x):+.2f}")


table("r09_controls.log", ["small", "adn", "gelu", "const", "big", "loop", "loop0"],
      [("adn", "small"), ("gelu", "small"), ("const", "small"), ("adn", "gelu"), ("adn", "const"), ("big", "small"), ("loop", "adn"), ("loop0", "small"), ("loop", "loop0")])
table("ext.log", ["small", "gelu", "adn", "soft", "big"],
      [("gelu", "small"), ("adn", "small"), ("soft", "small"), ("adn", "gelu"), ("soft", "gelu"), ("adn", "soft"), ("big", "small")])

print("\n== edges_ctrl_summary.csv  (R07-B, accuracy % after the last batch, mean of 12 streams)")
for r in csv.DictReader(open(R / "edges_ctrl_summary.csv")):
    print(" ".join(f"{k}={v}" for k, v in r.items()))
for name in ("ngram_scale.csv", "r11_frontier.csv", "r11_mix.csv", "r11_by_position.csv", "r11_by_order.csv", "deeper_table.csv",
             "llm_raster_7000.csv", "llm_raster_2000.csv", "llm_pairs.csv", "weight_table.csv", "weight_table_pairs.csv", "active_group.csv", "r18_switches.csv"):
    print(f"\n== {name}")
    print((R / name).read_text().strip())
