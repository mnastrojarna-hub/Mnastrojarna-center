"""R11 data, count tables of every depth: quality against size. Reuses the estimator of ngram_scale.py.

Usage: r11_frontier.py LM_PY AGNEWS_DIR R11_DIR OUT_CSV   (run in an empty working directory; data.py writes train.bin/test.bin there)
Self-check: depth 5 must reproduce the BPB of r11/economics.csv (serve-0-0) and r11/confirm.csv (limit 1).
"""

import csv, importlib.util, runpy, sys
from pathlib import Path
import numpy as np

spec = importlib.util.spec_from_file_location("ngram_scale", Path(__file__).with_name("ngram_scale.py"))
ns = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ns)


def load(r11):
    argv, sys.argv = sys.argv, ["data.py", argv_folder]
    rows = runpy.run_path(str(Path(r11) / "data.py"))["rows"]  # last file processed = test, shuffled
    sys.argv = argv
    arr = lambda b: np.frombuffer(b, dtype=np.uint8).reshape(-1, 97).astype(np.int64)
    return arr(Path("train.bin").read_bytes()), arr(Path("test.bin").read_bytes()), arr(b"".join(rows[7000:]))


argv_folder = sys.argv[2]
if __name__ == "__main__":
    train, test, confirm = load(sys.argv[3])
    assert train.shape[0] == 110000 and test.shape[0] == 7000 and confirm.shape[0] == 590
    with open(sys.argv[4], "w") as f:
        w = csv.writer(f)
        w.writerow("depth contexts pairs approx_MB_serve_format test_bpb confirm_bpb".split())
        for depth in range(0, 6):
            p, cells, edges = ns.probs(train, test, depth)
            q = ns.probs(train, confirm, depth)[0]
            row = [depth, cells, edges, round((cells * 12 + edges * 8) / 1e6, 3), round(float(-np.log2(p).mean()), 5), round(float(-np.log2(q).mean()), 5)]
            w.writerow(row)
            print(*row, flush=True)
        assert abs(row[4] - 1.82530734546) < 1e-5 and abs(row[5] - 1.81000200549) < 1e-5
        print("self-check against r11/economics.csv and r11/confirm.csv passed")
