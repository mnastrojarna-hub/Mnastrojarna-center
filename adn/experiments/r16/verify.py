import csv

for seed in [17, 41, 89]:

    def rows(name):
        return list(csv.DictReader(open(name + str(seed) + ".csv")))

    records = rows("sleep")
    assert len(records) == 24
    for mode in ("target", "random", "flat"):
        r = [x for x in records if x["mode"] == mode]
        assert r[6]["before_fit"] == r[0]["after_fit"]
        assert r[7]["before_fit"] == r[1]["after_fit"]
        assert int(r[5]["live_bytes"]) < int(r[4]["live_bytes"])
    assert [x["live_bytes"] for x in records if x["mode"] == "target"] == [
        x["live_bytes"] for x in records if x["mode"] == "random"
    ]
    r = [x for x in rows("local") if x["policy"] == "prune"]
    assert len(r) == 6 and int(r[4]["freed"]) > 0 and int(r[5]["created"]) > 0
    assert r[2]["post_full"] == r[5]["post_full"]
print("R16: restore, matched allocations, pruning and regrowth passed")
