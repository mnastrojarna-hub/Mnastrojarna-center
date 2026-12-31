"""A3: memory of facts outside the weights, read as text.

The store is Simple English Wikipedia (wikimedia/wikipedia, 20231101.simple; 242 thousand articles, 267 MB of text) cut
into passages of at most 600 characters.  For every MMLU question the TOP_K passages that share the most (rare) words
with the question and its four choices are put in front of the question (TF-IDF, no model involved).  The same
questions are scored without and with the store.  The bill: the store lives on disk, but reading it costs
computation, because the passages are extra tokens the model has to run through.

With the environment variable ADNR_TABLE=K:KIND:WORK_DIR every model first gets the table of weights (weight_table.py).

Usage: memory.py DATA_DIR OUT_CSV PER_SUBJECT TOP_K MODEL [...]
"""

import csv, os, pickle, sys, time
import numpy as np
import pandas as pd
import adnr

data, out, per_subject, top_k = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
items = adnr.mmlu_items(data, per_subject)
cache = out.replace(".csv", f"_passages_{per_subject}_{top_k}.pkl")
if os.path.exists(cache):
    found = pickle.load(open(cache, "rb"))
else:
    from sklearn.feature_extraction.text import TfidfVectorizer
    start, passages = time.time(), []
    for title, text in pd.read_parquet(f"{data}/wiki/20231101.simple/train-00000-of-00001.parquet")[["title", "text"]].itertuples(index=False):
        piece = ""
        for para in text.split("\n"):
            para = para.strip()
            if len(para) < 40:
                continue
            if len(piece) + len(para) > 600 and piece:
                passages.append(f"{title}: {piece}")
                piece = ""
            piece = (piece + " " + para).strip()[:600]
        if piece:
            passages.append(f"{title}: {piece}")
    vec = TfidfVectorizer(sublinear_tf=True, stop_words="english", min_df=2, max_features=300000, dtype=np.float32)
    store = vec.fit_transform(passages)
    queries = vec.transform([p.split("\n\n", 1)[1].rsplit("Answer:", 1)[0] for _, p, _ in items])
    found = []
    for a in range(0, len(items), 64):
        scores = (queries[a : a + 64] @ store.T).toarray()
        for row in scores:
            found.append([passages[j] for j in np.argsort(-row)[:top_k]])
    pickle.dump(found, open(cache, "wb"))
    print(f"store: {len(passages)} passages, searched in {time.time() - start:.0f}s", flush=True)
with_store = [(s, "".join(x + "\n\n" for x in found[i]) + p, a) for i, (s, p, a) in enumerate(items)]
rows = []
for name in sys.argv[5:]:
    start = time.time()
    tok, model = adnr.load(name)
    stored, madds, _ = adnr.bill(model)
    if os.environ.get("ADNR_TABLE"):
        import weight_table
        k, kind, work = os.environ["ADNR_TABLE"].split(":")
        os.makedirs(f"{work}/{name.split('/')[-1]}", exist_ok=True)
        weight_table.apply(model, tok, data, k, kind, f"{work}/{name.split('/')[-1]}")
    r0, p0 = adnr.mmlu(model, tok, items)
    r1, p1 = adnr.mmlu(model, tok, with_store, batch=4)
    n0, n1 = (sum(len(tok.encode(p)) for _, p, _ in x) for x in (items, with_store))
    d = r1 - r0
    rows.append([name, stored, len(items), top_k, round(100 * r0.mean(), 2), round(100 * r1.mean(), 2), round(100 * d.mean(), 2),
                 round(196 * d.std(ddof=1) / np.sqrt(len(d)), 2), round(p0.mean(), 4), round(p1.mean(), 4), round(n1 / n0, 2), round(time.time() - start)])
    print(*rows[-1], flush=True)
    np.savez(out.replace(".csv", f"_{name.split('/')[-1]}.npz"), without=r0, with_store=r1)
    with open(out, "w") as f:
        w = csv.writer(f)
        w.writerow("model stored_numbers questions passages correct_pct correct_with_store_pct change_points ci95_points prob_correct prob_correct_with_store tokens_ratio seconds".split())
        w.writerows(rows)
    del model
