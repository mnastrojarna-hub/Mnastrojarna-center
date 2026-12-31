from consolidate import *


def worker(cfg):
    policy, k, l, n, s = cfg
    a = t.tensor([r[4:] for r in trial((256, policy, s), k, l, n)], dtype=t.float64)
    return [[*cfg, i, *a[i : i + 10].mean(0).tolist()] for i in (20, 30, 50)]


if __name__ == "__main__":
    jobs = [
        (p, k, l, n, s)
        for s in range(30, 35)
        for l, n in ((1, 2), (5, 5), (3, 4))
        for p, k in [("count", 3), ("count", 5), ("benefit", 8), ("adaptive", 8)]
    ]
    with mp.get_context("fork").Pool(6) as pool, open("adaptive.csv", "w") as f:
        writer = csv.writer(f)
        writer.writerow(
            "policy slots lifetime transient seed start core_acc total_acc recall transient_in_bank promotions bank_size selected".split()
        )
        for batch in pool.imap_unordered(worker, jobs):
            writer.writerows(batch)
            f.flush()
