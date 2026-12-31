"""One-thread inference only. Inputs in RAM, no I/O inside timed region."""

from run import *
from graph import job as discover
import statistics


def measure(name, fn, nbytes, ref):
    a = fn()
    t.testing.assert_close(a, ref, atol=2e-5, rtol=1e-4)
    for _ in range(10):
        fn()
    samples = []
    for _ in range(9):
        start = time.perf_counter()
        for _ in range(50):
            fn()
        samples.append((time.perf_counter() - start) * 20000)
    writer.writerow(
        [name, nbytes, statistics.median(samples), min(samples), max(samples)]
    )


def size(x):
    return x.element_size() * x.numel()


with open(ROOT / "speed.csv", "w") as f, t.inference_mode():
    writer = csv.writer(f)
    writer.writerow("mode payload_bytes median_us min_us max_us".split())
    w, _ = discover((1024, "grow", 0), export=True)
    s = w.to_sparse_csr()
    for b in (1, 32, 256):
        x = t.randn(b, 1024)
        ref = x @ w.T
        measure("dense_" + str(b), lambda: x @ w.T, size(w), ref)
        measure(
            "csr_" + str(b),
            lambda: (s @ x.T).T,
            sum(map(size, [s.values(), s.crow_indices(), s.col_indices()])),
            ref,
        )
    m = Net(64, "grow")
    m.load_state_dict(t.load(ROOT / "demo.pt", weights_only=True))
    m.eval()
    x, r, y, q, path = next(testdata(832015, False))

    def build():
        return votes(m(x), r).argmax(-1)

    def lookup(p):
        a = q
        for rel in path:
            a = p[t.arange(len(q))[:, None], rel, a]
        return a

    cached = build()
    ref = lookup(cached)
    measure("build_and_query", lambda: lookup(build()), 0, ref)
    measure("query_cached", lambda: lookup(cached), size(cached), ref)
    measure("build", build, size(cached), cached)
