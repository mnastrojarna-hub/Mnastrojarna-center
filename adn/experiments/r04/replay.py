"""Reproduce the seed-71 raw rows from the optional checkpoint archive."""

from joint import *

if __name__ == "__main__":
    with open(ROOT / "joint.csv") as f:
        rows = [
            r for r in csv.DictReader(f) if r["memory"] == "raw" and r["seed"] == "71"
        ]
    assert len(rows) == 4
    op = learn_op(71)
    sets = load()
    for r in rows:
        mode, d, D = r["mode"], int(r["width"]), int(r["directions"])
        m = Model(mode, d, D)
        m.load_state_dict(
            t.load(ROOT / "data" / f"{mode}_{d}_{D}_71.pt", weights_only=True)
        )
        values = test(m.eval(), sets, op)[0][2:]
        expected = [float(r[name]) for name in NAMES + ["all5", "rule", "learned"]]
        assert max(abs(a - b) for a, b in zip(values, expected)) < 0.0002
        print("PASS", mode, d, D, values)
