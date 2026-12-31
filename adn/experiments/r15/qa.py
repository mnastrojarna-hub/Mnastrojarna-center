import json, re, random, csv
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from collections import Counter
from pathlib import Path

data = json.load(open("data/squad.json"))["data"]
rng = random.Random(1503)
train = []
test = []
titles = []
facts = {}


def norm(x):
    return " ".join(re.findall(r"\w+", x.casefold()))


def hist(t):
    return bool(
        re.search(
            r"war|empire|history|revolution|dynasty|conquest|renaissance|ottoman|crusade|medieval|treaty",
            t,
            re.I,
        )
    )


seen = set()
for k, d in enumerate(data):
    titles.append(d["title"])
    rows = []
    for p in d["paragraphs"]:
        for q in p["qas"]:
            s = norm(q["question"])
            if not s or s in seen:
                continue
            seen.add(s)
            rows.append((s, k, [norm(a["text"]) for a in q["answers"]]))
    rng.shuffle(rows)
    i = max(1, len(rows) // 5)
    train += rows[i:]
    test += rows[:i]


def features(rows):
    return [r[0] for r in rows]


vec = TfidfVectorizer(
    ngram_range=(1, 2), max_features=100000, dtype=np.float32, sublinear_tf=True
)
x = vec.fit_transform(features(train))
z = vec.transform(features(test))
y = np.array([r[1] for r in train])
u = np.array([r[1] for r in test])
nearest = []
for i in range(0, len(test), 256):
    sim = z[i : i + 256] @ x.T
    nearest.extend(np.asarray(sim.argmax(1)).reshape(-1).tolist())
labels = np.array([r[1] for r in train])


def summary(out, name, mask):
    ids = [i for i in range(len(test)) if mask(i)]
    out.writerow(
        [
            name,
            len(ids),
            sum(train[nearest[i]][1] == test[i][1] for i in ids),
            sum(train[nearest[i]][2][0] in test[i][2] for i in ids),
        ]
    )


with open("qa.csv", "w") as f:
    out = csv.writer(f)
    out.writerow(["group", "total", "correct_topic", "correct_answer"])
    summary(out, "all", lambda i: True)
    summary(out, "history_by_title", lambda i: hist(titles[test[i][1]]))
ids = sorted(range(len(titles)), key=lambda i: (not hist(titles[i]), -sum(y == i)))[:32]
from sklearn.linear_model import SGDClassifier
from sklearn.preprocessing import normalize

keep = np.isin(y, ids)
probe = np.isin(u, ids)
a = np.array([ids.index(i) for i in y[keep]])
b = np.array([ids.index(i) for i in u[probe]])
clf = SGDClassifier(loss="hinge", max_iter=15, random_state=1503).fit(x[keep], a)
p = normalize(clf.decision_function(x[keep]))
q = normalize(clf.decision_function(z[probe]))
np.savez("data/topics.npz", x=p.astype("f"), z=q.astype("f"), y=a, u=b)
print(
    len(train),
    len(test),
    len(titles),
    len(a),
    len(b),
    (q.argmax(1) == b).mean(),
    flush=True,
)
print([titles[i] for i in ids])
