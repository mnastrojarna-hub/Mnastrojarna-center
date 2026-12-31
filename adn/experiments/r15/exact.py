"""Sorted external memory control. Recreate RNG stream from multi.py."""

import numpy as np, csv, time

with open("exact.csv", "w") as f:
    w = csv.writer(f)
    w.writerow(["seed", "items", "bytes", "unique", "accuracy", "batch_ms"])
    for seed in [17, 41, 89]:
        rng = np.random.default_rng(seed)
        for dim in [32, 32, 32, 32, 4, 18, 32, 22]:
            if dim == 22:
                rng.integers(200, size=50000)
            rng.normal(size=(dim, 64))
        rng.integers(10, size=(12, 2, 5000))
        stream = rng.integers(65536, size=(1048576, 5), dtype="i")
        for n in [65536, 131072, 1048576]:
            key = stream[:n, :4].astype("<u2").view("<u8").ravel()
            answer = (stream[:n, 4] % 64).astype("u1")
            idx = key.argsort()
            keys = key[idx]
            values = answer[idx]
            assert (np.diff(keys) > 0).all()
            start = time.perf_counter()
            indices = keys.searchsorted(key)
            assert np.array_equal(keys[indices], key)
            pred = values[indices]
            w.writerow(
                [
                    seed,
                    n,
                    keys.nbytes + values.nbytes,
                    len(keys),
                    (pred == answer).mean(),
                    (time.perf_counter() - start) * 1000,
                ]
            )
