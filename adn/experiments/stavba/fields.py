"""Do fields of knowledge that belong together use the same neurons?

Reads OUT_fields.npz written by active_group.py: for each of the 57 MMLU subjects and two halves (A, B) of its test
questions, how much every middle-layer neuron varies.  Half A of one subject is compared with half B of another, so a
subject compared with itself (A with B) shows how much is real and how much is noise.
  similarity  correlation of the two profiles after the part common to all subjects is taken away
  overlap     share of the quarter of most used neurons that the two have in common (25 % = no more than chance)
Written: a 57 x 57 table of similarities, the nearest neighbours of every subject and a line-up of the subjects in which
similar ones stand next to each other.

Usage: fields.py OUT_fields.npz OUT_PREFIX
"""

import csv, sys
import numpy as np

z = np.load(sys.argv[1])
subjects, halves = [str(s) for s in z["subjects"]], z["halves"].astype(np.float32)
n = len(subjects)
p = halves.reshape(n, 2, -1)
p = p / p.mean((0, 1), keepdims=True).clip(1e-9)          # every neuron relative to its own average use
a, b = p[:, 0] - p[:, 0].mean(0), p[:, 1] - p[:, 1].mean(0)  # what is special for the subject
a, b = a / np.linalg.norm(a, axis=1, keepdims=True), b / np.linalg.norm(b, axis=1, keepdims=True)
sim = a @ b.T
sim = (sim + sim.T) / 2
layers, inter = halves.shape[1], halves.shape[2]
top = np.zeros((n, 2, layers, inter), dtype=bool)
order = np.argsort(-halves.reshape(n, 2, layers, inter), axis=-1)[..., : inter // 4]
np.put_along_axis(top, order, True, axis=-1)
ta, tb = top[:, 0].reshape(n, -1).astype(np.float32), top[:, 1].reshape(n, -1).astype(np.float32)
over = ta @ tb.T / ta.sum(1)[:, None]
over = (over + over.T) / 2
off = ~np.eye(n, dtype=bool)
stems = ["physics", "mathematics", "history", "biology", "chemistry", "computer_science", "psychology", "medicine", "law", "economics"]
family = np.zeros((n, n), dtype=bool)
for st in stems:
    members = [i for i, s in enumerate(subjects) if st in s]
    for i in members:
        for j in members:
            family[i, j] = i != j
lines = [f"subjects {n}, layers {layers}, neurons per layer {inter}",
         f"similarity: same subject (half A vs half B) {sim.diagonal().mean():.3f} | subjects with the same word in the name "
         f"({int(family.sum() / 2)} pairs) {sim[family].mean():.3f} | all other pairs {sim[off & ~family].mean():.3f}",
         f"overlap of the most used quarter: same subject {100 * over.diagonal().mean():.1f} % | same word in the name "
         f"{100 * over[family].mean():.1f} % | all other pairs {100 * over[off & ~family].mean():.1f} % | chance 25.0 %"]
hits = sum(family[i, np.argsort(-np.where(off[i], sim[i], -9))[0]] for i in range(n) if family[i].any())
lines.append(f"subjects whose nearest neighbour has the same word in the name: {hits} of {int(family.any(1).sum())}")
for s in ("college_physics", "college_mathematics", "professional_law", "professional_medicine", "philosophy", "machine_learning"):
    if s in subjects:
        i = subjects.index(s)
        near = np.argsort(-np.where(off[i], sim[i], -9))[:5]
        lines.append(f"{s}: " + ", ".join(f"{subjects[j]} {sim[i, j]:.2f}" for j in near))
w = np.where(off, sim - sim[off].min(), 0)                 # line-up: second eigenvector of the similarity graph
lap = np.diag(w.sum(1)) - w
vec = np.linalg.eigh(lap)[1][:, 1]
lines.append("line-up: " + " | ".join(subjects[i] for i in np.argsort(vec)))
print("\n".join(lines))
open(sys.argv[2] + "_summary.txt", "w").write("\n".join(lines) + "\n")
open(sys.argv[2] + "_lineup.txt", "w").write(";".join(                 # for the page: the line-up with three nearest neighbours each
    f"{subjects[i]}:{','.join(subjects[j] for j in np.argsort(-np.where(off[i], sim[i], -9))[:3])}" for i in np.argsort(vec)) + "\n")
with open(sys.argv[2] + "_similarity.csv", "w") as f:
    c = csv.writer(f)
    c.writerow(["subject"] + subjects)
    for i, s in enumerate(subjects):
        c.writerow([s] + [round(float(v), 3) for v in sim[i]])
