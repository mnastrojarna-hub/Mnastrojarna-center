import csv


def rows(s):
    with open(s + ".csv") as f:
        return [list(map(int, r)) for r in list(csv.reader(f))[1:]]


a = rows("audit")
assert len(a) == 10521 and sum(r[-1] for r in a) == 687
a = [r for r in a if r[1]]
h, r, t, c = map(rows, ["hits", "reader", "routing", "capacity"])
assert len(a) == len(h) == len(r) == len(t) == len(c) == 500
for old, hit, ans, route, control in zip(a, h, r, t, c):
    ans=ans[1:]
    assert old[-2:] == control[:2]
    assert hit[0] == ans[1] and hit[ans[-1]] == ans[3]
    assert (route[0] == 0) == bool(old[2])
for j in range(1, 9):
    print(j, sum(hit[route[j]] for hit, route in zip(h, t)))
print("All 500 matched examples checked")
