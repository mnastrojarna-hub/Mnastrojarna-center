"""Warm single-thread CPU forward benchmark. One retrained fixed16 replicate."""

import mix as m
from mix import c, t, F, time, csv, ROOT, random
import statistics as st

cache = {}
original = m.evaluate


@t.no_grad()
def capture(net, i, bank, part):
    baseline = original(net, i, bank, part)
    x, y, z, u = c.DATA[i][0], c.DATA[i][1], c.DATA[i][4], c.DATA[i][5]
    h = net.core(m.encode(net, i, x[bank]))
    A = F.normalize(h)
    p = net.head[i](h).softmax(-1)
    target = F.one_hot(y[bank], p.size(1)).float()
    fast = t.linalg.solve(A.T @ A + 0.3 * t.eye(A.size(1)), A.T @ (target - p))

    def predict(z, mode):
        h = net.core(m.encode(net, i, z))
        out = net.head[i](h).softmax(-1)
        if mode == "plain":
            return out
        B = F.normalize(h)
        if mode == "both":
            v, j = (B @ A.T).topk(8)
            out = 0.75 * out + 0.25 * (
                target[j] * t.softmax(v * 20, dim=1).unsqueeze(-1)
            ).sum(1)
        return out + 0.5 * (B @ fast)

    for mode, k in [("plain", 1), ("fast", 3), ("both", 4)]:
        assert abs(
            float((predict(z, mode).argmax(1) == u).float().mean()) - baseline[k]
        ) <= 2 / len(u)
    cache[i, len(bank)] = (predict, z)
    return baseline


if __name__ == "__main__":
    m.init("large")
    m.evaluate = capture
    rows = m.job(("large", 256, "fixed16", 1101))
    with open(ROOT / "large.csv") as f:
        ref = {
            (r["replay"], r["task"]): float(r["both"])
            for r in csv.DictReader(f)
            if r["name"] == "fixed16" and r["seed"] == "1101"
        }
    assert len(rows) == len(ref) == 24
    assert all(r[-2] == ref[r[4], r[5]] for r in rows)
    rng = random.Random(301)
    with t.inference_mode(), open(ROOT / "speed.csv", "w") as f:
        writer = csv.writer(f)
        writer.writerow(
            ["batch", "mode", "capacity", "median_us_per_batch", "p90_us_per_batch"]
        )
        for bs in [1, 32]:
            timers = {
                ("plain", 512): [],
                ("fast", 2048): [],
                ("both", 512): [],
                ("both", 1024): [],
                ("both", 2048): [],
            }
            for repeat in range(24):
                keys = list(timers)
                rng.shuffle(keys)
                for mode, n in keys:
                    start = time.perf_counter_ns()
                    for i in range(8):
                        fn, z = cache[i, n]
                        fn(z[bs * repeat : bs * (repeat + 1)], mode).argmax(1)
                    value = (time.perf_counter_ns() - start) / 8000
                    if repeat >= 4:
                        timers[mode, n].append(value)
            for (mode, n), times in timers.items():
                writer.writerow(
                    [
                        bs,
                        mode,
                        n if mode != "plain" else 0,
                        round(st.median(times), 2),
                        round(st.quantiles(times, n=10)[8], 2),
                    ]
                )
