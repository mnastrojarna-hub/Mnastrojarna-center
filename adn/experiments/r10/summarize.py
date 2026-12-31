import statistics as st, csv, json
from pathlib import Path

root = Path(__file__).parent
rows = list(csv.DictReader(open(root / "raster.csv")))
assert len(rows) == 27
lookup = {
    (
        int(r["seed"]),
        int(r["depth"]),
        int(r["slots"]),
        int(r["abstract"]),
        int(r["direct"]),
    ): r
    for r in rows
}
assert len(lookup) == 27
ref = list(csv.DictReader(open(root.parent / "r09" / "ngram.csv")))
for item in ref:
    seed = int(item["seed"])
    base = lookup[seed, 5, 0, 0, 0]
    assert abs(float(base["bpb"]) - float(item["test_bpb"])) < 1e-5
    for (s, d, cap, g, control), r in lookup.items():
        if s != seed:
            continue
        for field in ["bpb", "seen", "novel", "accuracy"]:
            assert r[field] == lookup[s, d, 0, g, 0][field]
        assert r["novel_n"] == base["novel_n"]
    if seed == 901:
        for mode in ("small", "adn"):
            diag = json.load(open(root / (mode + ".json")))
            assert int(base["novel_n"]) == diag["novel_n"]
            rr = [
                json.loads(line.split(" ", 1)[1])
                for line in open(root.parent / "r09" / "results.log")
            ]
            old = next(x for x in rr if x["model"] == mode and x["seed"] == seed)
            assert abs(old["bpb"] - diag["bpb"]) < 1e-4
with open(root / "summary.csv", "w") as f:
    w = csv.writer(f)
    keys = list(rows[0])[1:]
    w.writerow(keys)
    for d, cap, g, control in dict.fromkeys(k[1:] for k in lookup):
        group = [lookup[s, d, cap, g, control] for s in (901, 902, 903)]
        vals = [round(st.mean(float(x[k]) for x in group), 7) for k in keys]
        w.writerow(vals)
        print(*vals)
