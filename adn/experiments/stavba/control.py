"""The control the review of 1 January 2027 asked for: the routine tasks sorted with no neural network at all.

Counts of words and of pairs of words in the item, weighted by how rare they are (TF-IDF), and one linear layer on top
(a linear support-vector classifier).  The same stored cases and the same test items as routine.py, the bare text of
the item (no instruction).  Nothing is tuned on the test items: the settings are the library's defaults.
A second row reads groups of 2 to 5 letters instead of words.
Also measured on the running program: seconds to learn, microseconds per test item (one thread) and megabytes of
what has to be kept (the weights that are not zero, 4 bytes each + 4 bytes of position, and the list of words).

Usage: control.py OUT_CSV TASK:DIR:N[,N...] [...]
"""

import csv, sys, time
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.svm import LinearSVC
import routine

rows = []
for spec in sys.argv[2:]:
    task, folder, sizes = spec.split(":")
    sizes = [int(x) for x in sizes.split(",")]
    items = routine.load_task(task, folder, raw=True)[1]
    test, test_y = items("test", 1000)
    store, store_y = items("train", max(sizes))
    for n in sizes:
        for label, reader in (("words and pairs of words", dict(ngram_range=(1, 2))), ("groups of 2 to 5 letters", dict(analyzer="char_wb", ngram_range=(2, 5)))):
            start = time.time()
            counts = TfidfVectorizer(sublinear_tf=True, **reader)
            layer = LinearSVC().fit(counts.fit_transform(store[:n]), store_y[:n])
            learn = time.time() - start
            start = time.time()
            choice = layer.predict(counts.transform(test))
            per_item = (time.time() - start) / len(test) * 1e6
            acc = choice == test_y
            megabytes = (np.count_nonzero(layer.coef_) * 8 + sum(len(w.encode()) + 4 for w in counts.vocabulary_)) / 1e6
            rows.append([task, label, n, len(test), round(100 * acc.mean(), 2), routine.ci(acc), int(len(test) - acc.sum()), round(megabytes, 1), round(learn, 1), round(per_item)])
            print(*rows[-1], flush=True)
            np.save(f"{sys.argv[1][:-4]}_{task}_{n}_{label.split()[0]}.npy", acc)
with open(sys.argv[1], "w") as f:
    w = csv.writer(f)
    w.writerow("task reads stored_cases items correct_pct ci95_points errors megabytes seconds_to_learn microseconds_per_item".split())
    w.writerows(rows)
