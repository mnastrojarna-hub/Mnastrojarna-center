from hybrid import *


def check():
    for l in (0, 1, 2, 4):
        idx, w = wiring(1024, 73, l)
        x, y = data(idx, w, 601)
        for j, v in [full(x, y), local(x, y), hybrid(x, y)[:2]]:
            assert (j.sort(dim=1).values.diff(dim=1) > 0).all()
            assert j.min() >= 0 and j.max() < 1024
            reference = y[:32] @ x.T
            t.testing.assert_close(
                v[:32], reference.gather(1, j[:32]), atol=0.0005, rtol=0.0001
            )
    assert all(
        len(list(csv.reader(open(ROOT / f"{name}.csv")))) == n + 1
        for name, n in [("search", 270), ("hybrid", 160), ("speed", 12)]
    )
    print("PASS R03")


if __name__ == "__main__":
    check()
