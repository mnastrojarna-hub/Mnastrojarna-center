"""Exploratory paired controls for separating routing from sparsity."""

from lifelong import *

if __name__ == "__main__":
    models = [
        ("fixed", 256, 0),
        ("fixed", 256, 8),
        ("grow", 256, 8),
        ("dense", 256, 16),
        ("fixed", 384, 16),
    ]
    execute(
        [(m, d, D, s, "balanced") for m, d, D in models for s in range(201, 207)],
        "isolate",
        int(sys.argv[1]),
    )
