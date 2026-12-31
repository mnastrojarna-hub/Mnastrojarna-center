"""Additional CPU check after the neural runs. No tuning on evaluation labels."""

import lm, sys, math, csv
from collections import defaultdict, Counter
import torch as t

tr, _, test = lm.data(sys.argv[1])


def pairs(rows):
    for row in rows.tolist():
        text = bytes(row)
        for i in range(1, len(text)):
            yield text[max(0, i - 5) : i], text[i]


with open("ngram.csv", "w") as f:
    writer = csv.writer(f)
    writer.writerow(["seed", "train_targets", "unique_contexts", "test_bpb"])
    for s in range(901, 904):
        idx = t.randperm(len(tr), generator=t.Generator().manual_seed(s + 600))[:2048]
        counts = defaultdict(Counter)
        for h, y in pairs(tr[idx]):
            for i in range(len(h) + 1):
                counts[h[i:]][y] += 1
        assert sum(counts[b""].values()) == 196608
        loss = 0
        for h, y in pairs(test):
            p = 1 / 256
            for i in reversed(range(len(h) + 1)):
                row = counts.get(h[i:])
                if row:
                    p = (row[y] + len(row) * p) / (row.total() + len(row))
            loss -= math.log2(p)
        print(s, len(counts), loss / test.size(0) / 96)
        writer.writerow([s, 196608, len(counts), loss / test.size(0) / 96])
