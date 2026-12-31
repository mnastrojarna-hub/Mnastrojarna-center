"""Count exact overlaps after preprocessing, irrespective of label."""

from model import *
import hashlib


def rows(x):
    return [hashlib.sha256(a).digest() for a in x.numpy()]


if __name__ == "__main__":
    with open("audit.csv", "w") as f:
        out = csv.writer(f)
        out.writerow(
            "dataset train test classes reused_test_rows unique_test_rows".split()
        )
        for name, (x, y, z, u), count in zip(NAMES, load(), CLASSES):
            assert y.min() == u.min() == 0 and y.max() == u.max() == count - 1
            base = set(rows(x))
            test = rows(z)
            out.writerow(
                [
                    name,
                    len(x),
                    len(z),
                    count,
                    sum(a in base for a in test),
                    len(set(test)),
                ]
            )
