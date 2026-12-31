from consolidate import *


def case(cfg):
    policy, slots, life, change, seed = cfg
    rows = trial((256, policy, seed), slots, life, change)
    for begin, end in ((20, 30), (30, 40), (50, 60)):
        block = t.tensor([r[4:-1] for r in rows[begin:end]], dtype=t.float64)
        yield [*cfg, begin, *block.mean(0).tolist()]


def worker(cfg):
    return list(case(cfg))


if __name__ == "__main__":
    jobs = [
        (p, k, l, n, s)
        for s in range(10, 15)
        for l, n in ((1, 2), (5, 5))
        for p, k in [
            ("count", 1),
            ("count", 3),
            ("count", 5),
            ("count", 8),
            ("slow", 3),
            ("fire_scaled", 3),
            ("immediate", 3),
            ("benefit", 3),
        ]
    ]
    random.Random(12).shuffle(jobs)
    with mp.get_context("fork").Pool(6) as pool, open("stress.csv", "w") as f:
        writer = csv.writer(f)
        writer.writerow(
            "policy slots lifetime transient seed start core_acc total_acc recall transient_in_bank promotions bank_size".split()
        )
        for batch in pool.imap_unordered(worker, jobs):
            writer.writerows(batch)
            f.flush()
