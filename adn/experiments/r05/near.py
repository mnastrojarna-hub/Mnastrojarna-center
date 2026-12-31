"""Close the remaining gaps in the one-point screening band."""

import runners as r
import lifelong as l
import pandas as pd
import sys


def choose():
    x = pd.concat(
        [
            pd.read_csv(
                l.ROOT / (n + ".csv"), usecols=["mode", "width", "D", "post_val"]
            )
            for n in ("screen", "alternatives", "plastic")
        ]
    )
    s = x.groupby(["mode", "width", "D"]).post_val.mean()
    chosen = set(s[s >= s.max() - 0.01].index)
    for n in ("confirm", "extra_main", "extra_alt", "extra_plastic", "isolate"):
        tested = pd.read_csv(l.ROOT / (n + ".csv"), usecols=["mode", "width", "D"])
        chosen -= set(tested.groupby(["mode", "width", "D"]).size().index)
    # Retest the original 30 percent proposal even though it fell just outside the band.
    chosen.add(("benefit30", 256, 8))
    return sorted(chosen)


if __name__ == "__main__":
    models = choose()
    print(models, flush=True)
    l.Net = r.net
    l.execute(
        [(m, d, D, s, "balanced") for m, d, D in models for s in range(201, 207)],
        "near",
        int(sys.argv[1]),
    )
