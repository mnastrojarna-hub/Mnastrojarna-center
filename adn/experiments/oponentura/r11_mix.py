"""R11: does the small Transformer plus the count table predict better than each alone?

Takes Codex's own R11 control network (model.pt written by `r11/neural.py train`, unchanged) and the count table
built from the same 110 000 training windows, and mixes the probability each gives to the correct byte:
    p = w * p_network + (1 - w) * p_table
"one"     : a single weight w
"by order": one weight per length of the longest context the table knows at that position (0..depth)
Weights are chosen on the 590 "confirm" windows only and then applied once to the 7 000 test windows.

Usage: r11_mix.py LM_PY AGNEWS_DIR R11_DIR MODEL_PT OUT_CSV   (working directory must hold train.bin / test.bin of r11/data.py)
"""

import csv, importlib.util, sys
from pathlib import Path
import numpy as np
import torch as t

spec = importlib.util.spec_from_file_location("r11_frontier", Path(__file__).with_name("r11_frontier.py"))
fr = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fr)
ns, lm = fr.ns, fr.ns.lm

train, test, confirm = fr.load(sys.argv[3])
net = lm.LM(96, 3, "small")
net.load_state_dict(t.load(sys.argv[4], map_location="cpu", weights_only=True)["state"])
net.eval()
params = sum(p.numel() for p in net.parameters())


def network(rows):
    x = t.from_numpy(rows)
    with t.inference_mode():
        logits = t.cat([net(q[:, :-1])[0] for q in x.split(64)])
        return logits.double().log_softmax(-1).gather(-1, x[:, 1:, None]).squeeze(-1).exp().numpy()


bpb = lambda p: float(-np.log2(p).mean())
grid = np.linspace(0, 1, 41)
pn = {"confirm": network(confirm), "test": network(test)}
print("network params", params, "test BPB", round(bpb(pn["test"]), 5), "(r11/neural.json: 2.14442)", flush=True)
assert abs(bpb(pn["test"]) - 2.144422376937062) < 0.03  # retrained locally, same script and seed

with open(sys.argv[5], "w") as f:
    out = csv.writer(f)
    out.writerow("table_depth table_MB network_MB network_bpb table_bpb mix_one_weight mix_one_bpb mix_by_order_bpb "
                 "mix_vs_better_single_pct ci95_low_pct ci95_high_pct weights_by_order".split())
    for depth in (2, 3, 4, 5):
        pt, od = {}, {}
        for name, rows in (("confirm", confirm), ("test", test)):
            pt[name], cells, edges = ns.probs(train, rows, depth)
            od[name] = ns.probs.order.copy()
        w1 = min(grid, key=lambda w: bpb(w * pn["confirm"] + (1 - w) * pt["confirm"]))
        wk = []
        for k in range(depth + 1):
            m = od["confirm"] == k
            wk.append(float(min(grid, key=lambda w: bpb(w * pn["confirm"][m] + (1 - w) * pt["confirm"][m])) if m.sum() >= 200 else w1))
        wmap = np.array(wk)[od["test"]]
        mixed = wmap * pn["test"] + (1 - wmap) * pt["test"]
        # paired over the 7 000 test windows: mixture against the better of the two single predictors
        better = pt["test"] if bpb(pt["test"]) < bpb(pn["test"]) else pn["test"]
        gain = (np.log2(better) - np.log2(mixed)).mean(1)  # per window, negative = mixture better
        half = 1.96 * gain.std(ddof=1) / np.sqrt(len(gain))
        rel = lambda x: round(100 * float(x) / bpb(better), 2)
        row = [depth, round((cells * 12 + edges * 8) / 1e6, 3), round(params * 4 / 1e6, 3), round(bpb(pn["test"]), 5), round(bpb(pt["test"]), 5),
               round(float(w1), 3), round(bpb(w1 * pn["test"] + (1 - w1) * pt["test"]), 5), round(bpb(mixed), 5),
               rel(gain.mean()), rel(gain.mean() - half), rel(gain.mean() + half), " ".join(f"{w:.3f}" for w in wk)]
        out.writerow(row)
        print(*row, flush=True)
        if depth == 5:  # where in the 96-byte window does each predictor gain? (target index 1..96)
            with open(Path(sys.argv[5]).with_name("r11_by_position.csv"), "w") as g:
                pos = csv.writer(g)
                pos.writerow("targets network_bpb table5_bpb mix_by_order_bpb".split())
                for a, b in ((1, 8), (9, 16), (17, 32), (33, 64), (65, 96)):
                    band = [f"{a}-{b}"] + [round(bpb(x[:, a - 1 : b]), 4) for x in (pn["test"], pt["test"], mixed)]
                    pos.writerow(band)
                    print("position", *band, flush=True)
            # how often the table knows a context of each length, and how good each predictor is there
            with open(Path(sys.argv[5]).with_name("r11_by_order.csv"), "w") as g:
                o = csv.writer(g)
                o.writerow("longest_known_context share_of_targets weight_network network_bpb table5_bpb mix_bpb".split())
                for k in range(depth + 1):
                    m = od["test"] == k
                    if not m.any():
                        continue
                    line = [k, round(float(m.mean()), 4), round(wk[k], 3)] + [round(bpb(x[m]), 4) for x in (pn["test"], pt["test"], mixed)]
                    o.writerow(line)
                    print("order", *line, flush=True)
