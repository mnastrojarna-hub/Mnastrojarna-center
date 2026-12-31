"""The owner's original premise: a network stores far more different numbers than it needs.  A small table of values
and an address per connection ("chessboard": the value at A1, at D8 ...) should do.

Every weight matrix of a pretrained GPT-2 is rewritten so that it holds only K different numbers: its own table of K
values, fitted by one-dimensional k-means, and for every connection the address of the nearest value.  Nothing is
retrained and no data are used for the fit, so this is the crudest form of the idea (a lower bound on what it can do).
"Kc" (for example 16c) gives every column of a matrix its own table of K values instead of one table per matrix
(a column = the incoming weights of one neuron, or one dimension of the embeddings).
The rewritten model is scored on the same R11 windows as in llm_raster.py, alone and together with the token raster.
The mixing weights are the ones chosen for the untouched model on the confirm windows (results/llm_raster_2000.csv);
nothing is tuned for the rewritten models.  K = 0 means the untouched model.

size_MB: log2(K) bits per connection + the tables + everything that is not a matrix at 16 bits; the untouched model
is counted at 16 bits per weight, the format such models are normally stored in.

Usage: weight_table.py LM_PY AGNEWS_DIR R11_DIR OUT_DIR N_TEST MODEL:K[,K...] [MODEL:K[,K...] ...]
"""

import csv, importlib.util, math, sys, time
from pathlib import Path
import numpy as np
import torch as t
from transformers import AutoModelForCausalLM

here = Path(__file__).parent
jobs, sys.argv = [a.split(":") for a in sys.argv[6:]], sys.argv[:6]  # llm_raster.py then prepares the windows and the raster only
spec = importlib.util.spec_from_file_location("llm_raster", here / "llm_raster.py")
lr = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lr)
mix = {r["model"]: [float(x) for x in r["weight_of_core_by_known_context"].split()] for r in csv.DictReader(open(here / "results/llm_raster_2000.csv")) if r["weight_of_core_by_known_context"]}
gen = t.Generator().manual_seed(1)


def table(w, k, per_column):
    """The matrix rewritten with only k different values (k-means in one dimension), in the whole matrix or in each column."""
    if per_column:
        x = w.t().contiguous()
        s, ones = x.sort(dim=1).values, t.ones_like(x)
        c = s[:, ((t.arange(k) + 0.5) / k * s.shape[1]).long()].contiguous()
        for _ in range(15):
            i = t.searchsorted(((c[:, 1:] + c[:, :-1]) / 2).contiguous(), s)
            n = t.zeros_like(c).scatter_add_(1, i, ones)
            c = t.where(n > 0, t.zeros_like(c).scatter_add_(1, i, s) / n.clamp(min=1), c).sort(dim=1).values.contiguous()
        return c.gather(1, t.searchsorted(((c[:, 1:] + c[:, :-1]) / 2).contiguous(), x)).t()
    v = w.flatten()
    s = (v[t.randint(len(v), (2_000_000,), generator=gen)] if len(v) > 2_000_000 else v).double().sort().values
    c = s[((t.arange(k) + 0.5) / k * len(s)).long()]  # start: evenly spaced quantiles
    for _ in range(40):
        i = t.bucketize(s, (c[1:] + c[:-1]) / 2)
        n = t.bincount(i, minlength=k)
        c = t.where(n > 0, t.zeros(k, dtype=t.double).index_add_(0, i, s) / n.clamp(min=1), c).sort().values
    return c.float()[t.bucketize(v, ((c[1:] + c[:-1]) / 2).float())].view_as(w)


rows, n, novel = [], len(lr.test_seqs), lr.novel
for name, ks in jobs:
    model = AutoModelForCausalLM.from_pretrained(name).eval()
    original = {a: p.detach().clone() for a, p in model.named_parameters() if p.dim() == 2}
    in_tables, rest = sum(p.numel() for p in original.values()), sum(p.numel() for p in model.parameters() if p.dim() != 2)
    w = np.array(mix[name])[lr.od["test"]]
    for spec_k in ks.split(","):
        k, col = int(spec_k.rstrip("c")), spec_k.endswith("c")
        start, err, tot = time.time(), 0.0, 0.0
        with t.no_grad():
            for a, p in model.named_parameters():
                if p.dim() == 2:
                    p.copy_(original[a] if k == 0 else table(original[a], k, col))
                    err, tot = err + float((p - original[a]).double().pow(2).sum()), tot + float(original[a].double().pow(2).sum())
        pc = lr.score(model, lr.test_seqs)
        aw, at = lr.per_window(-np.log2(pc), lr.test_seqs)
        mw, mt = lr.per_window(-np.log2(w * pc + (1 - w) * lr.pr["test"]), lr.test_seqs)
        bits = 16 if k == 0 else math.log2(k)  # per connection, before the tables are added
        tables = sum(p.shape[1] for p in original.values()) if col else len(original)
        size = (in_tables * bits / 8 + rest * 2 + (0 if k == 0 else 2 * k * tables)) / 1e6
        rows.append([name, in_tables + rest, k, "column" if col else "matrix", round(8 * size * 1e6 / (in_tables + rest), 2), round(size, 1), n, round(100 * err / tot, 3), round(lr.tailbpb(at), 4), round(lr.tailbpb(mt), 4),
                     round(lr.tailbpb(at, novel), 4), round(lr.tailbpb(mt, novel), 4), round(lr.bpb(aw), 4), round(lr.bpb(mw), 4)])
        np.savez(Path(sys.argv[4]) / f"weight_table_{name}_{spec_k}.npz", alone=aw, mixed=mw, alone_tail=at, mixed_tail=mt, size=size)
        print(*rows[-1], f"{time.time() - start:.0f}s", flush=True)
        with open(Path(sys.argv[4]) / "weight_table.csv", "w") as f:
            c = csv.writer(f)
            c.writerow("model params values_per_table table_per bits_per_weight size_MB windows weight_error_pct tail_bpb tail_bpb_with_raster novel_tail_bpb novel_tail_bpb_with_raster "
                       "whole_bpb whole_bpb_with_raster".split())
            c.writerows(rows)
