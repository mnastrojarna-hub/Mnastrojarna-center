from pathlib import Path

src = Path("../r16/language.py").read_text()
exec(src[: src.index("vec = TfidfVectorizer")])
import pickle, csv
from sklearn.neural_network import MLPClassifier
from sklearn.preprocessing import StandardScaler

texts, data = pickle.load(open("sample.pkl", "rb"))
examples = []
for q, g, a, top, _ in data:
    for j in (g, top[0]):
        tok, x = features(norm(q), texts[j])
        examples.append((x, np.isin(tok, list(a))))
xx = np.vstack([x for x, y in examples])
lens = [len(x) for x, y in examples]
sc = StandardScaler()
tr = sc.fit_transform(np.array(xs, "f"))
ev = sc.transform(xx)


def measure(s):
    return np.array(
        [
            int(y[z.argmax()])
            for (x, y), z in zip(examples, np.split(s, np.cumsum(lens)[:-1]))
        ]
    ).reshape(-1, 2)


results = {"linear": measure(xx @ clf.coef_[0])}
for width in [16, 128]:
    for seed in [17, 41, 89]:
        model = MLPClassifier(
            hidden_layer_sizes=(width, width),
            max_iter=12,
            batch_size=512,
            random_state=seed,
            tol=0,
            n_iter_no_change=13,
        )
        model.fit(tr, ys)
        results[f"mlp{width}_{seed}"] = measure(model.predict_proba(ev)[:, 1])
        print(width, seed, results[f"mlp{width}_{seed}"].sum(0), flush=True)
np.savetxt(
    "capacity.csv",
    np.column_stack(list(results.values())),
    fmt="%i",
    delimiter=",",
    header=",".join(n + "_" + p for n in results for p in ["oracle", "first"]),
    comments="",
)
