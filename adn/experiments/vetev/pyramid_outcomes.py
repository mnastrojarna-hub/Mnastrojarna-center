"""A quick look without a limit: does a memory of past outcomes by subject (and by similar questions) add to the plain margin of the
14B level, for the hand-off to the 110B top?  Thresholds and the memory come from one half, the numbers from the other."""
import sys, zlib, numpy as np
sys.path.insert(0, __import__("os").path.dirname(__import__("os").path.abspath(__file__)))
import pyramid_trained as P
folder, records = sys.argv[1], sys.argv[2]  # the card folder of G13 (level 14B) and the folder with the public records (110B.npz)
q = P.read(f"{folder}/g13_questions.json")
Z = np.load(f"{records}/110B.npz")
where, _ = P.pair(q, Z["subject"], Z["text"])
n = len(Z["ok"]); have = np.zeros(n, bool); have[where[where >= 0]] = True
L, _ = P.levels_of(folder, len(where))
mine = np.flatnonzero(where >= 0)
def placed(v, fill=0.0):
    out = np.full(n, fill, np.float32); out[where[mine]] = np.asarray(v, np.float32)[mine]; return out
rng = np.random.default_rng(0); dev = np.zeros(n, bool); dev[rng.permutation(n)[: n // 2]] = True
test, dev = ~dev & have, dev & have
subject, top = Z["subject"], Z["ok"].astype(bool)
ok, sure = L["14B"]["plain"]; ok, sure = placed(ok).astype(bool), placed(sure)
tails = np.array([""] * n, object); tails[where[mine]] = np.array(q["tail"], object)[mine]
COST = 14.2 / 111.0

def auroc(s, y):
    order = np.argsort(s); r = np.empty(len(s)); r[order] = np.arange(1, len(s) + 1)
    pos = y.sum(); return float((r[y].sum() - pos * (pos + 1) / 2) / (pos * (len(y) - pos)))

def cascade(score, allowed=1.0):
    """threshold on the dev half: the most questions kept with a loss of at most `allowed` points there; read on the test half"""
    best = None
    for t in np.quantile(score[dev], np.linspace(0, 1, 401)):
        keep = score[dev] >= t
        lost = 100 * (top[dev].mean() - np.where(keep, ok[dev], top[dev]).mean())
        if lost <= allowed and (best is None or keep.mean() > best[0]): best = (keep.mean(), t)
    keep = score[test] >= best[1]
    lost = 100 * (top[test].mean() - np.where(keep, ok[test], top[test]).mean())
    return 100 * keep.mean(), 1 / (COST + 1 - keep.mean()), lost

def logistic(X, y, steps=3000, lr=0.5):
    mu, sd = X.mean(0), X.std(0) + 1e-9; Xn = (X - mu) / sd; w, b = np.zeros(X.shape[1]), 0.0
    for _ in range(steps):
        p = 1 / (1 + np.exp(-(Xn @ w + b))); g = p - y
        w -= lr * (Xn.T @ g / len(y) + 1e-3 * w); b -= lr * g.mean()
    return lambda Z: ((Z - mu) / sd) @ w + b

subs = sorted(set(subject[have]))
prior = {s: (ok[dev & (subject == s)].mean() if (dev & (subject == s)).any() else ok[dev].mean()) for s in subs}   # the level's record by subject
prior_top = {s: (top[dev & (subject == s)].mean() if (dev & (subject == s)).any() else top[dev].mean()) for s in subs}
ps, pt = np.array([prior.get(s, 0.5) for s in subject], np.float32), np.array([prior_top.get(s, 0.5) for s in subject], np.float32)

# a memory of similar questions: words hashed into 4096 counts, the 20 nearest questions of the dev half, their share of right answers
def bag(text):
    v = np.zeros(4096, np.float32)
    for w in str(text).lower().split():
        v[zlib.crc32(w.encode()) % 4096] += 1
    return v
B = np.stack([bag(t) for t in tails]); B = np.log1p(B) * np.log(len(B) / (1 + (B > 0).sum(0))); B /= np.linalg.norm(B, axis=1, keepdims=True) + 1e-9
D = np.flatnonzero(dev); sim = B @ B[D].T
sim[D, np.arange(len(D))] = -1  # a dev question does not see itself
near = np.argsort(-sim, 1)[:, :20]
knn = ok[D][near].mean(1).astype(np.float32)
knn_same = np.array([(ok[D][near[i]] * (subject[D][near[i]] == subject[i])).sum() / max(1, (subject[D][near[i]] == subject[i]).sum()) for i in range(n)], np.float32)

rows = [("plain margin (unmodified 14B level)", sure)]
for name, feats in (("margin + the level's record by subject", [sure, ps]), ("margin + record by subject + top's record by subject", [sure, ps, pt]),
                    ("margin + 20 similar questions of the memory", [sure, knn]), ("margin + subject + similar questions", [sure, ps, pt, knn, knn_same])):
    X = np.stack(feats, 1); f = logistic(X[dev], ok[dev].astype(float)); rows.append((name, f(X).astype(np.float32)))
rows += [("record by subject alone", ps), ("similar questions alone", knn)]
print(f"test questions {int(test.sum())}, level right {100 * ok[test].mean():.2f} %, top right {100 * top[test].mean():.2f} %; ceiling (level keeps what it has right): "
      f"{100 * ok[test].mean():.1f} % kept, saving {1 / (COST + 1 - ok[test].mean()):.2f}x")
for name, s in rows:
    kept, saving, lost = cascade(s)
    print(f"{name:58s} sorts right from wrong {auroc(s[test], ok[test]):.4f} | kept {kept:5.1f} % | saving {saving:.3f}x | measured loss {lost:+.2f}")
