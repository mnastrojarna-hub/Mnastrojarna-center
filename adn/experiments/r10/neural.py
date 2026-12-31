"""One matched diagnostic seed. Capture trained model before the R09 memory experiment."""

import prepare, sys, json, time, statistics, resource
from prepare import t, lm

sets = lm.data(sys.argv[1])
mode = sys.argv[2]
assert mode in ("small", "adn")


def capture(net, bank, test):
    train = sets[0][
        t.randperm(len(sets[0]), generator=t.Generator().manual_seed(1501))[:2048]
    ]
    rows = [bytes(x) for x in train.tolist()]
    seen = {x[j - 5 : j] for x in rows for j in range(5, 97)}
    flags = t.tensor(
        [[bytes(x[j - 5 : j]) in seen for j in range(5, 97)] for x in test.tolist()]
    )
    with t.inference_mode():
        scores = t.cat([net(q[:, :-1])[0] for q in test.split(16)])
        loss = -scores.log_softmax(-1).gather(-1, test[:, 1:, None]).squeeze(
            -1
        ) / lm.math.log(2)

        def timed():
            start = time.perf_counter()
            for q in test.split(16):
                net(q[:, :-1])[0].softmax(-1)
            return time.perf_counter() - start

        timed()
        sec = statistics.median(timed() for i in range(3))
        start = time.perf_counter()
        for row in test[:3]:
            # True sequential generation, full prefix, no KV cache.
            prefix = row[:1].view(1, 1)
            for _ in range(96):
                nxt = net(prefix)[0][:, -1].argmax(-1, keepdim=True)
                prefix = t.cat([prefix, nxt], dim=1)
        gen = (time.perf_counter() - start) / 288
    out = dict(
        model=mode,
        seed=901,
        bpb=float(loss.mean()),
        seen=float(loss[:, 4:][flags].mean()),
        novel=float(loss[:, 4:][~flags].mean()),
        novel_n=int((~flags).sum()),
        eval_us=sec * 1e6 / loss.numel(),
        greedy_us=gen * 1e6,
        rss_kib=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,
    )
    print("DIAG", out, flush=True)
    with open(mode + ".json", "w") as f:
        json.dump(out, f, indent=2)
    return [None] * 3


lm.with_memory = capture
lm.run(sets, 256, 6, 256, mode, 901)
