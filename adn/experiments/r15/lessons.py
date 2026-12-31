import numpy as np, json, csv, random, sys
from pathlib import Path
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import SGDClassifier
from sklearn.neighbors import NearestNeighbors
from sklearn.preprocessing import normalize
from sklearn.metrics import accuracy_score
from sklearn.utils.extmath import safe_sparse_dot
from collections import Counter

seed = 1502
rng = np.random.default_rng(seed)


def save(name, x, y, z, u):
    print(
        name,
        len(y),
        len(u),
        len(set(y)),
        (np.argmax(z, axis=1) == u).mean() if z.shape[1] == max(y) + 1 else "",
        flush=True,
    )
    np.savez(
        "data/" + name + ".npz",
        x=x.astype("f"),
        z=z.astype("f"),
        y=np.asarray(y, dtype="i"),
        u=np.asarray(u, dtype="i"),
    )


def texts(name, train, test):
    a, y = zip(*train)
    b, u = zip(*test)
    vec = TfidfVectorizer(
        ngram_range=(1, 2), max_features=45000, dtype=np.float32, sublinear_tf=True
    )
    x = vec.fit_transform(a)
    z = vec.transform(b)
    m = SGDClassifier(loss="log_loss", max_iter=15, tol=1e-4, random_state=seed).fit(
        x, y
    )

    def code(t):
        return normalize(
            m.decision_function(t) - m.decision_function(t).mean(1, keepdims=True)
        )

    save(name, code(x), y, code(z), np.array(u))


def news(part):
    return [
        (a + " " + b, int(l) - 1)
        for l, a, b in csv.reader(open("../r04/data/" + part + ".csv"))
    ]


train = news("train")
seen = set(t for t, y in train)
texts("news", train, [(x, y) for x, y in news("test") if x not in seen])


def cz(f):
    out = []
    for row in open("data/" + f + ".conllu"):
        if row.startswith("#") or not row.strip():
            continue
        t = row.split("\t")
        if len(t) > 5:
            out.append((t[1], t[3]))
    return out


a, b = cz("cz"), cz("cztest")
vocab = sorted(set(t[1] for t in a))
vec = TfidfVectorizer(
    analyzer="char", ngram_range=(2, 4), max_features=6000, dtype=np.float32
)


def codes(a):
    return ["^" + w + "$" for w, y in a], np.array([vocab.index(y) for w, y in a])


a = a[::3]
x, y = codes(a)
z, u = codes([t for t in b if t[1] in vocab])
x = vec.fit_transform(x)
z = vec.transform(z)
m = SGDClassifier(loss="hinge", max_iter=8, random_state=seed).fit(x, y)
save(
    "czech", normalize(m.decision_function(x)), y, normalize(m.decision_function(z)), u
)
