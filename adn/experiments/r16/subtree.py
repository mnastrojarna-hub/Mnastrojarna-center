"""Contract inactive children, never overwrite the surviving branches."""

from sleep import *

with tempfile.TemporaryDirectory() as tmp, open(
    "subtree" + str(seed) + ".csv", "w"
) as f:
    w = csv.writer(f)
    w.writerow(
        "seed policy full_initial active_after full_after full_restored children_removed ram_before ram_after archive_bytes reload_ms identical".split()
    )
    full = banks[0]
    hot = full[:8192]
    first, _ = routes(hot)
    used = np.zeros(65536, bool)
    for _ in range(2):
        used[first] = True
    for policy in ["unused", "random"]:
        parent, link, child = consolidate(full, "target")
        baseline = infer((parent, link, child), full)
        old_size = parent.nbytes + link.nbytes + child.nbytes
        idx = np.where((link >= 0) & ~used)[0]
        if policy == "random":
            idx = np.random.default_rng(seed + 815).choice(
                np.where(link >= 0)[0], len(idx), replace=False
            )
        path = Path(tmp) / "cold.npz"

        def select(ix):
            return child[(link[ix, None] + np.arange(4)).ravel()]

        np.savez_compressed(path, index=idx.astype("uint16"), leaves=select(idx))
        link[idx] = -1
        keep = np.where(link >= 0)[0]
        child = select(keep)
        link[keep] = np.arange(len(keep)) * 4
        after = parent.nbytes + link.nbytes + child.nbytes
        active = test((parent, link, child), hot)
        all_acc = test((parent, link, child), full)
        start = time.perf_counter()
        with np.load(path, allow_pickle=False) as archive:
            ids = archive["index"]
            link[ids] = len(child) + 4 * np.arange(len(ids))
            child = np.concatenate([child, archive["leaves"]])
        ms = (time.perf_counter() - start) * 1000
        pred = infer((parent, link, child), full)
        assert np.array_equal(pred, baseline)
        w.writerow(
            [
                seed,
                policy,
                np.mean(baseline == full[:, 4]) * 100,
                active,
                all_acc,
                np.mean(pred == full[:, 4]) * 100,
                len(idx) * 4,
                old_size,
                after,
                path.stat().st_size,
                ms,
                1,
            ]
        )
