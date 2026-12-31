from hybrid import *
import time, resource, statistics, gc


def measure(args):
    d, l, mode = args
    idx, w = wiring(d, 90, l)
    x, y = data(idx, w, 4902)
    fn = hybrid if mode == "hybrid" else full
    gc.collect()

    def rss():
        return int(open("/proc/self/status").read().split("VmRSS:")[1].split()[0])

    before = rss()
    samples = []
    for i in range(6):
        start = time.perf_counter()
        z = fn(x, y)
        samples.append(1000 * (time.perf_counter() - start))
        del z
    return [
        *args,
        before,
        resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,
        statistics.median(samples[1:]),
        min(samples[1:]),
        max(samples[1:]),
    ]


if __name__ == "__main__":
    with open(ROOT / "speed.csv", "w") as f, mp.get_context("fork").Pool(
        1, maxtasksperchild=1
    ) as pool:
        out = csv.writer(f)
        out.writerow(
            "width scattered mode before_kib peak_kib median_ms min_ms max_ms".split()
        )
        for row in pool.imap(
            measure,
            [
                (d, l, m)
                for d in (2048, 8192)
                for l in (0, 1, 4)
                for m in ("full", "hybrid")
            ],
        ):
            out.writerow(row)
            f.flush()
