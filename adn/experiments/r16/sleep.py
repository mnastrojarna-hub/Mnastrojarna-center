"""One independently pageable region per high two address bits."""

import csv, sys, tempfile, time
from pathlib import Path
import numpy as np

seed = int(sys.argv[1])
rng = np.random.default_rng(seed)
banks = []
for i in range(3):
    a = rng.integers(16384, size=(65536, 5), dtype="i")
    a[:, :4] += 16384 * i
    a[:, 4] %= 64
    banks.append(a)


def routes(a):
    x = a[:, :4]
    first = (x % 16384) * 4 + (np.roll(x, -1, axis=1) & 3)
    lower = np.roll(x, -2, axis=1) & 3
    return first, lower


def fit(ids, y, size):
    hist = np.zeros((size, 64), np.uint16)
    np.add.at(hist, (ids, y), 1)
    top = np.argpartition(hist, -4, axis=1)[:, -4:]
    strength = np.take_along_axis(hist, top, axis=1)
    assert strength.max() < 256
    return np.stack((top, strength), axis=-1).astype("u1"), np.count_nonzero(
        hist, axis=1
    )


def consolidate(a, mode, keep=None):
    first, lower = routes(a)
    label = np.broadcast_to(a[:, 4, None], first.shape)
    parent, load = fit(first, label, 65536)
    split = load > 4
    if keep is not None:
        split |= keep
    if mode == "flat":
        split[:] = False
    if mode == "random":
        split = np.random.default_rng(seed + 100).permutation(split)
    link = np.full(65536, -1, "i")
    link[split] = np.arange(split.sum()) * 4
    mask = split[first]
    child, _ = (
        fit(link[first[mask]] + lower[mask], label[mask], 4 * int(split.sum()))
        if mask.any()
        else (np.empty((0, 4, 2), "u1"), None)
    )
    return parent, link, child


def infer(state, a):
    parent, link, child = state
    first, lower = routes(a)
    entries = parent[first]
    mask = link[first] >= 0
    if mask.any():
        entries[mask] = child[link[first[mask]] + lower[mask]]
    scores = np.zeros((len(a), 64), "i")
    np.add.at(
        scores,
        (np.arange(len(a))[:, None, None], entries[:, :, :, 0]),
        entries[:, :, :, 1],
    )
    return scores.argmax(1)


def size(live):
    return sum(t.nbytes for region in live.values() for t in region)


def test(state, a):
    return np.mean(infer(state, a) == a[:, 4]) * 100


if __name__ == "__main__":
    with open(
        "sleep" + str(seed) + ".csv", "w"
    ) as f, tempfile.TemporaryDirectory() as tmp:
        w = csv.writer(f)
        w.writerow(
            "seed mode phase region daylight before_fit after_fit live_bytes disk_bytes added_cells removed_cells restored_ms".split()
        )
        for mode in ["flat", "random", "target"]:
            live = {}
            last = {}
            cache = Path(tmp) / mode
            cache.mkdir()
            for phase, q in enumerate([0, 1, 0, 1, 2, 2, 0, 1], 1):
                # Awake. Routing to an unloaded region yields an abstention.
                a = banks[q]
                q = int(a[0, 0] >> 14)
                assert (a[:, :4] >> 14 == q).all()
                prior = size(live)
                day = test(live[q], a) if q in live else 0
                assert size(live) == prior
                # Sleep. Move inactive regions to disk, then restore or learn.
                last[q] = phase
                removed = 0
                added = 0
                for b in list(live):
                    if phase - last[b] >= 2:
                        np.savez_compressed(cache / f"{b}.npz", *live[b])
                        removed += 65536 + len(live[b][2])
                        del live[b]
                path = cache / f"{q}.npz"
                ms = 0
                if path.exists():
                    start = time.perf_counter()
                    with np.load(path, allow_pickle=False) as archive:
                        live[q] = tuple(archive[k] for k in archive.files)
                    ms = (time.perf_counter() - start) * 1000
                    path.unlink()
                    added += 65536 + len(live[q][2])
                before = test(live[q], a) if q in live else 0
                if q not in live:
                    live[q] = consolidate(a, mode)
                    added += 65536 + len(live[q][2])
                acc = test(live[q], a)
                if before:
                    assert before == acc
                w.writerow(
                    [
                        seed,
                        mode,
                        phase,
                        q,
                        day,
                        before,
                        acc,
                        size(live),
                        sum(x.stat().st_size for x in cache.iterdir()),
                        added,
                        removed,
                        ms,
                    ]
                )
                f.flush()
