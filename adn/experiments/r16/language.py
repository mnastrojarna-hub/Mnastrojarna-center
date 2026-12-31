import re, json, random, csv
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression


def words(t):
    return re.findall(r"\w+", t)


def norm(t):
    return " ".join(words(t.lower()))


def load(name):
    paragraphs = []
    questions = []
    seen = set()
    for doc in json.load(open("data/" + name + ".json"))["data"]:
        for block in doc["paragraphs"]:
            paragraphs.append(block["context"])
            for q in block["qas"]:
                key = norm(q["question"])
                if key in seen:
                    continue
                seen.add(key)
                questions.append(
                    (key, len(paragraphs) - 1, {norm(a["text"]) for a in q["answers"]})
                )
    return paragraphs, questions


p, train = load("squad")
dev, test = load("dev")
known = {x[0] for x in train}
test = [t for t in test if t[0] not in known]


def features(q, t):
    tokens = words(t)
    low = [v.lower() for v in tokens]
    qs = set(q.split())
    hit = np.array([v in qs and len(v) > 2 for v in low], float)
    near = np.convolve(np.pad(hit, (6, 6)), np.ones(13), mode="valid")
    date = "when" in qs or "year" in qs
    count = "many" in qs or "much" in qs
    person = "who" in qs or "where" in qs
    rows = []
    for i, (v, l) in enumerate(zip(tokens, low)):
        prev = low[i - 1] if i else ""
        num = v.isdigit()
        capital = v[0].isupper()
        rows.append(
            [
                hit[i],
                l in qs,
                near[i],
                num,
                capital,
                len(v) > 3,
                prev in ("in", "on", "from", "by", "was", "is"),
                prev in qs,
                date * num,
                count * num,
                person * capital,
                i / len(tokens),
                date * num * (len(v) == 4),
                v.isupper(),
                near[i] * capital,
                near[i] * num,
                len(l) == 1,
            ]
        )
    return low, np.asarray(rows, "f")


rng = random.Random(161)
xs = []
ys = []
for q, i, answers in rng.sample(train, 15000):
    tok, x = features(q, p[i])
    starts = {
        i
        for a in answers
        if a
        for i, v in enumerate(tok)
        if v == a.split()[0] and tok[i : i + len(a.split())] == a.split()
    }
    if not starts:
        continue
    for j in sorted(starts | set(rng.sample(range(len(tok)), min(12, len(tok))))):
        xs.append(x[j])
        ys.append(j in starts)
clf = LogisticRegression(max_iter=200).fit(xs, ys)
vec = TfidfVectorizer(
    stop_words="english",
    ngram_range=(1, 2),
    min_df=2,
    sublinear_tf=True,
    dtype=np.float32,
)
docs = vec.fit_transform(p + dev)
queries = vec.transform([q for q, i, a in test])
n = np.zeros(8, int)
for j in range(0, len(test), 128):
    sim = (queries[j : j + 128] @ docs.T).toarray()
    for row, (q, i, answers) in zip(sim, test[j : j + 128]):
        top = np.argpartition(-row, 3)[:4]
        best = row.argmax()
        n[0] += 1
        n[1] += best == len(p) + i
        n[2] += len(p) + i in top
        for z, txt in enumerate(
            [dev[i], (p[best] if best < len(p) else dev[best - len(p)])]
        ):
            t, x = features(q, txt)
            k = np.argmax(x @ clf.coef_[0])
            n[3 + 2 * z] += t[k] in answers
            n[4 + 2 * z] += any(
                a and t[k : k + len(a.split())] == a.split() for a in answers
            )
        n[7] += any(len(a.split()) == 1 for a in answers)
with open("language.csv", "w") as f:
    w = csv.writer(f)
    w.writerow(
        "queries correct_top1 correct_top4 oracle_exact oracle_start pipeline_exact pipeline_start single_word_available".split()
    )
    w.writerow(n)
print(len(p), len(dev), n)
