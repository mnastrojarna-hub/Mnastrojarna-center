import numpy as np, csv, pickle


def read(name):
    return np.loadtxt(name + ".csv", delimiter=",", skiprows=1, dtype=int)


a = read("audit")
assert (a[:, [2, 4, 5, 6]].sum(0) == [5916, 4460, 1140, 687]).all()
a = a[a[:, 1] == 1]
r = read("reader")[:,1:]
w = read("word")
c = read("capacity")
routes = read("routing")
assert np.array_equal(a[:, 5:], c[:, :2])
assert np.array_equal(a[:, 2], routes[:, 0] == 0)
texts, data = pickle.load(open("sample.pkl", "rb"))
pred = pickle.load(open("pred.pkl", "rb"))
hits = np.array(
    [
        [pred[i, j][1] in ans for j in top]
        for i, (_, g, ans, top, sim) in enumerate(data)
    ],
    int,
)
np.savetxt(
    "hits.csv",
    hits,
    delimiter=",",
    fmt="%i",
    header="rank1,rank2,rank3,rank4",
    comments="",
)
assert np.array_equal(hits[:, 0], r[:, 1])
rng = np.random.default_rng(1701)
boot = rng.integers(len(a), size=(10000, len(a)))


def summary(name, y, ref):
    diff = y - ref
    ci = np.percentile(diff[boot].mean(1), [2.5, 97.5])
    out.writerow([name, *np.round(100 * np.array([y.mean(), diff.mean(), *ci]), 3)])


with open("summary.csv", "w") as f:
    out = csv.writer(f)
    out.writerow(["method", "accuracy", "delta_vs_reference", "low", "high"])
    for name, score in [
        ("linear17", c[:, 1]),
        ("mlp16", c[:, 3:8:2].mean(1)),
        ("mlp128", c[:, 9:14:2].mean(1)),
        ("distil_word", w[:, 0]),
        ("distil_span", r[:, 1]),
    ]:
        summary(name, score, c[:, 1])
    for name, score in [
        ("oracle", r[:, 0]),
        ("read4", r[:, 3]),
        ("word_limit", w[:, 0]),
        ("linear_router", hits[np.arange(len(a)), routes[:, 2]]),
    ]:
        summary(name, score, r[:, 1])

    def pick(cols):
        return hits[np.arange(len(a))[:, None], routes[:, cols]].mean(1)

    flat = pick([3, 5, 7])
    adn = pick([4, 6, 8])
    summary("flat", flat, r[:, 1])
    summary("adn", adn, r[:, 1])
    summary("depth_vs_flat", adn, flat)
print("totals", r.sum(0), w.sum(0), "free mismatch", sum(w[:, 1] != r[:, 1]))
print("right paragraph", (routes == routes[:, :1]).mean(0))
print("exact on correct paragraph", r[a[:, 2] == 1, 1].sum())
print(open("summary.csv").read())
