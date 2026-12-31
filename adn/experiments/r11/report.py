import statistics as st, csv, json


def rows(name):
    return list(csv.DictReader(open(name + ".csv")))


local = rows("runs")
for a, b in zip(local, rows("github"), strict=True):
    assert abs(float(a["bpb"]) - float(b["bpb"])) < 1e-6 and a["hash"] == b["hash"]
for r in rows("confirm"):
    print(
        "confirm",
        r["limit"],
        100 * (float(r["bpb"]) / float(rows("confirm")[0]["bpb"]) - 1),
    )
allrows = rows("isolated")
with open("economics.csv", "w") as f:
    out = csv.writer(f)
    out.writerow(
        [
            "model",
            "file_MB",
            "peak_MiB",
            "bpb",
            "top1_pct",
            "score_seconds_per_million",
            "gen_seconds_per_million",
            "gen_thread_seconds_per_million",
        ]
    )
    for model in dict.fromkeys((r["format"], r["limit"], r["fast"]) for r in allrows):
        a = [r for r in allrows if (r["format"], r["limit"], r["fast"]) == model]
        assert len(a) == 2 and a[0]["hash"] == a[1]["hash"]

        def metric(k):
            return st.mean(float(r[k]) for r in a)

        gen = metric("gen_s") / 0.448
        out.writerow(
            [
                "-".join(model),
                metric("bytes") / 1e6,
                max(int(r["rss_kib"]) for r in a) / 1024,
                metric("bpb"),
                100 * metric("top1"),
                metric("score_s") / 0.672,
                gen,
                gen,
            ]
        )
    m = json.load(open("neural.json"))
    gen = st.median(m["gen_s_1024"]) / 0.065536
    out.writerow(
        [
            "transformer",
            m["bytes"] / 1e6,
            m["rss_kib"] / 1024,
            m["bpb"],
            100 * m["top1"],
            st.median(m["score_s"]) / 0.672,
            gen,
            gen * m["threads"],
        ]
    )
