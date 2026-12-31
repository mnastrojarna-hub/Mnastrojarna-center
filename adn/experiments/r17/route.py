import sys, pickle, numpy as np, random, csv, re
from pathlib import Path
from sklearn.linear_model import LogisticRegression

sys.path.insert(0, "../r16")
sys.argv = ["sleep.py", "17"]
import sleep
from sleep import consolidate, infer
import inspect

exec(
    inspect.getsource(sleep.fit)
    .replace("strength.max() < 256", "strength.max() < 65536")
    .replace("u1", "u2"),
    sleep.__dict__,
)


def feats(q, top, sim):
    q = norm(q)
    words = q.split()
    content = set(
        w
        for w in words
        if len(w) > 2
        and w
        not in (
            "the",
            "are",
            "and",
            "who",
            "how",
            "what",
            "where",
            "which",
            "when",
            "was",
            "did",
            "for",
            "from",
            "with",
            "that",
        )
    )
    pairs = set(zip(words, words[1:]))
    features = []
    for idx, s in zip(top, sim):
        text = corpus[idx]
        t = text.split()
        overlap = content.intersection(t)
        sentences = text.split(" . ")
        peak = max(
            [len(content.intersection(sentence.split())) for sentence in sentences]
        )
        features.extend(
            [
                s,
                len(overlap) / max(len(content), 1),
                len(pairs.intersection(zip(t, t[1:]))) / max(len(pairs), 1),
                peak / max(len(content), 1),
                np.log1p(len(t)),
                max(
                    [
                        sum(w in content for w in t[j : j + 12])
                        for j in range(0, len(t), 6)
                    ]
                    or [0]
                ),
            ]
        )
    return features


def norm(t):
    return " ".join(re.findall(r"\w+", t.lower()))


if not Path("routing.npz").exists():
    src = Path("prepare.py").read_text()
    exec(src[: src.index("found = list(" if "found = list(" in src else "found=list(")])
    corpus = [" . ".join(norm(u) for u in txt.split(". ")) for txt in p + dev]
    subset = pickle.load(open("sample.pkl", "rb"))[1]
    trainset = random.Random(1701).sample(train, 12000)

    def pack(records):
        return np.array(
            [feats(q, top, sim) for q, g, _, top, sim in records]
        ), np.array(
            [list(top).index(g) if g in top else 4 for q, g, _, top, sim in records]
        )

    retrieval = search(vec.transform([t[0] for t in trainset]))
    x, y = pack([(*t, *r) for t, r in zip(trainset, retrieval)])
    z, u = pack(subset)
    np.savez("routing.npz", x=x, y=y, z=z, u=u)
d = np.load("routing.npz")
x, y, z, u = [d[k] for k in "xyzu"]
std = x.std(0) + 1e-6
z = (z - x.mean(0)) / std
x = (x - x.mean(0)) / std
results = {"tfidf": np.zeros(len(u), int)}
model = LogisticRegression(max_iter=500).fit(x, y)
results["linear"] = model.predict_proba(z)[:, :4].argmax(1)
for seed in [17, 41, 89]:
    rng = np.random.default_rng(seed)

    def codes(x, y):
        bits = (x @ proj) > 0
        b = (
            np.packbits(bits.reshape(len(x), 4, 8), axis=-1)
            .reshape(len(x), 4)
            .astype("i")
        )
        # Four 8-bit hashes use independent quarters of the address space.
        return np.column_stack([b + np.arange(4) * 4096, y]).astype("i")

    proj = rng.normal(size=(x.shape[1], 32))
    a = codes(x, y)
    b = codes(z, np.zeros_like(u))
    for mode in ["flat", "target"]:
        state = consolidate(a, mode)
        r = infer(state, b)
        results[mode + str(seed)] = np.where(r == 4, 0, r)
        print(
            seed,
            mode,
            len(state[2]),
            np.mean(results[mode + str(seed)] == u),
            flush=True,
        )
np.savetxt(
    "routing.csv",
    np.column_stack([u, *results.values()]),
    fmt="%d",
    delimiter=",",
    header=",".join(["gold", *results]),
    comments="",
)
