"""The pyramid: a small model answers what it is sure of, the rest goes to a bigger one.

Reads the answers saved by answers.py.  A cascade is a list of models from the smallest to the biggest.  A question
goes to the first model; if the highest of its four probabilities is at least the threshold of that step, its answer
stands, otherwise the question goes on (the last model always answers).  The bill of a question is the sum of the
multiply-adds of all models that were asked (the work of a model whose answer was not used is paid for too).
Thresholds are chosen on one half of the questions and applied to the other half, and the other way round
(even / odd questions), so no threshold is tried on the questions it is scored on.  For each cascade the thresholds
with the lowest bill among those that keep, on the fitting half, at least the share of correct answers of
  "match": the biggest model alone        "minus2": the biggest model alone minus 2 points
are used.  Reported: share of correct answers, bill relative to the biggest model alone, share of questions that end
at each step, megabytes of all models of the cascade together, and how many times fewer multiply-adds than an
ordinary model of the same share of correct answers on the line (LINE_CSV; straight between neighbours on a
logarithmic axis).

A cascade ending in ":reader" does not use the highest probability as "how sure" but a reader of the direction vector:
a logistic regression on the 64 strongest directions of the vector the model has when it answers, plus its four
probabilities sorted, fitted on the MMLU validation questions to say whether the model's answer will be right.

Usage: cascade.py ANSWERS_DIR LINE_CSV OUT_CSV CASCADE [...]        CASCADE = file_stem+file_stem[+file_stem][:reader]
       (a file stem is e.g. Qwen2.5-0.5B_exact for ANSWERS_DIR/answers_Qwen2.5-0.5B_exact.npz)
"""

import csv, itertools, sys
import numpy as np

folder, line_csv, out = sys.argv[1:4]
line = [r for r in csv.DictReader(open(line_csv)) if "Qwen" in r["model"]]
line_q, line_madds = [float(r["correct_pct"]) for r in line], [float(r["madds_per_token"]) for r in line]


def line_at(q):
    """Multiply-adds of the ordinary model with q % correct; and whether q lies on the measured line."""
    i = int(np.clip(np.searchsorted(line_q, q) - 1, 0, len(line_q) - 2))
    w = (q - line_q[i]) / (line_q[i + 1] - line_q[i])
    return float(np.exp(np.log(line_madds[i]) + w * (np.log(line_madds[i + 1]) - np.log(line_madds[i])))), line_q[0] <= q <= line_q[-1]


def reader(x):
    """How sure the model should be of each test answer, read from its direction vector (fitted on validation questions)."""
    from sklearn.decomposition import PCA
    from sklearn.linear_model import LogisticRegression
    from sklearn.pipeline import make_pipeline
    from sklearn.preprocessing import StandardScaler
    feats = lambda vec, probs: np.concatenate([vec, np.sort(probs, 1)], 1)
    turn = make_pipeline(StandardScaler(), PCA(64, random_state=0)).fit(x["val_vec"].astype(np.float32))
    a = feats(turn.transform(x["val_vec"].astype(np.float32)), x["val_probs"])
    clf = make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)).fit(a, x["val_probs"].argmax(1) == x["val_answer"])
    return clf.predict_proba(feats(turn.transform(x["vec"].astype(np.float32)), x["probs"]))[:, 1]


grid = [0.0, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 0.98, 1.01]
rows = []
for spec in sys.argv[4:]:
    stems = spec.split(":")[0].split("+")
    m = [np.load(f"{folder}/answers_{s}.npz") for s in stems]
    answer = m[0]["answer"]
    sure = np.stack([reader(x) if spec.endswith(":reader") else x["probs"].max(1) for x in m])  # models x questions
    right = np.stack([(x["probs"].argmax(1) == answer) for x in m]).astype(float)
    cost = np.array([float(x["madds"]) for x in m])
    megabytes = sum(float(x["megabytes"]) for x in m)
    n, last = len(answer), len(m) - 1

    def run(th, idx):
        """-> correct (per question), bill (per question), step where it ended, for questions idx."""
        ended = np.full(len(idx), last)  # the first step that is sure enough answers
        open_ = np.ones(len(idx), dtype=bool)
        for step in range(last):
            stop = open_ & (sure[step, idx] >= th[step])
            ended[stop] = step
            open_ &= ~stop
        return right[ended, idx], np.cumsum(cost)[ended], ended

    halves = [np.arange(0, n, 2), np.arange(1, n, 2)]
    for goal, slack in (("match", 0.0), ("minus2", 2.0)):
        got_right, got_bill, got_end, chosen = np.zeros(n), np.zeros(n), np.zeros(n, dtype=int), []
        for fit, test in (halves, halves[::-1]):
            target = 100 * right[last, fit].mean() - slack
            best = None
            for th in itertools.product(grid, repeat=last):
                r, b, _ = run(th, fit)
                if 100 * r.mean() >= target and (best is None or b.mean() < best[0]):
                    best = (b.mean(), th)
            th = best[1]
            chosen.append(th)
            got_right[test], got_bill[test], got_end[test] = run(th, test)
        q, bill = 100 * got_right.mean(), got_bill.mean()
        d = got_right - right[last]
        ordinary, inside = line_at(q)
        rows.append([spec, goal, round(megabytes, 1), n, round(100 * right[last].mean(), 2), round(q, 2), round(100 * d.mean(), 2),
                     round(196 * d.std(ddof=1) / np.sqrt(n), 2), round(bill / cost[last], 3), round(cost[last] / bill, 2), round(ordinary / bill, 2), "" if inside else "outside",
                     " ".join(f"{100 * (got_end == s).mean():.0f}" for s in range(last + 1)), " | ".join(" ".join(f"{t:.2f}" for t in th) for th in chosen)])
        print(*rows[-1], flush=True)
    # what a judge who always knows which model is right would reach, and the cheapest bill for it
    ended = np.where(right.any(0), right.argmax(0), last)
    rows.append([spec, "perfect judge", round(megabytes, 1), n, round(100 * right[last].mean(), 2), round(100 * right.any(0).mean(), 2), "", "",
                 round(float(np.cumsum(cost)[ended].mean() / cost[last]), 3), "", "", "", " ".join(f"{100 * (ended == s).mean():.0f}" for s in range(last + 1)), ""])
    print(*rows[-1], flush=True)
with open(out, "w") as f:
    w = csv.writer(f)
    w.writerow("cascade goal megabytes_all_models questions biggest_alone_correct_pct correct_pct change_points ci95_points bill_vs_biggest times_cheaper_than_biggest "
               "times_cheaper_than_ordinary_of_same_grade note ended_at_step_pct thresholds_per_half".split())
    w.writerows(rows)
