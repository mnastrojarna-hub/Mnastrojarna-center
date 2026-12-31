from pathlib import Path

src = Path("../r16/language.py").read_text()
exec(src[: src.index("n = np.zeros")])
import pickle

orig = {}
for doc in json.load(open("data/dev.json"))["data"]:
    for block in doc["paragraphs"]:
        for question in block["qas"]:
            orig.setdefault(norm(question["question"]), question["question"])
ids = sorted(random.Random(1717).sample(range(len(test)), 500))


def search(x):
    for j in range(0, x.shape[0], 128):
        sim = (x[j : j + 128] @ docs.T).toarray()
        for row in sim:
            top = np.argpartition(-row, 3)[:4]
            top = top[np.argsort(-row[top], kind="stable")]
            top[0] = row.argmax()
            yield top, row[top]


found = list(search(queries))
subset = [(orig[test[i][0]], len(p) + test[i][1], test[i][2], *found[i]) for i in ids]
pickle.dump((p + dev, subset), open("sample.pkl", "wb"))
print("sample ready", flush=True)
texts = p + dev
rows = []
for i, ((q, gold, answers), (top, scores)) in enumerate(zip(test, found)):

    def answer(txt):
        t, x = features(q, txt)
        return int(t[np.argmax(x @ clf.coef_[0])] in answers)

    rows.append(
        (
            i,
            int(i in ids),
            int(top[0] == len(p) + gold),
            int(len(p) + gold in top),
            int(any(len(a.split()) == 1 for a in answers)),
            answer(dev[gold]),
            answer(texts[top[0]]),
        )
    )
np.savetxt(
    "audit.csv",
    rows,
    delimiter=",",
    fmt="%i",
    header="id,sample,top1,top4,possible,oracle,reader",
    comments="",
)
print(np.sum(rows, axis=0), flush=True)
