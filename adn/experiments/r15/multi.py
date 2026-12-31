import sys

pressure = "--pressure" in sys.argv
import numpy as np, ctypes as ct, csv

fn = ct.CDLL("./memory.so").apply
fn.argtypes = [ct.c_void_p, ct.c_int, ct.c_void_p, ct.c_int, ct.c_void_p]
fn.restype = None
names = "digits fashion activity letters news czech topics add".split()
f = open("pressure.csv" if pressure else "revised.csv", "w")
writer = csv.writer(f)
writer.writerow(
    [
        "seed",
        "slots",
        "mode",
        "round",
        "stage",
        "writes",
        "occupied",
        *names,
        "sum2",
        "sum6",
        "sum12",
        "all_new" if pressure else "first8192",
        "unused" if pressure else "last8192",
    ]
)
for seed in [17, 41, 89]:
    rng = np.random.default_rng(seed)
    train = []
    test = []
    offset = 0
    for name in names:
        if name == "add":
            ids = np.arange(200)
            z = np.column_stack(
                [np.eye(10)[ids // 20], np.eye(10)[ids // 2 % 10], np.eye(2)[ids % 2]]
            )
            u = ids // 20 + ids // 2 % 10 + ids % 2
            r = rng.integers(200, size=50000)
            x = z[r]
            y = u[r]
            base = offset
        else:
            a = np.load("data/" + name + ".npz")
            x, y, z, u = [a[k] for k in "xyzu"]
        w = rng.normal(size=(x.shape[1], 64)).astype("f")

        def pack(x, y):
            h = np.packbits(x.astype("f") @ w > 0, axis=1).view("<u2")
            return np.ascontiguousarray(np.column_stack([h, y + offset]), dtype="i")

        train.append(pack(x, y))
        test.append(pack(z, u))
        offset += int(y.max() + 1)
    digits = rng.integers(10, size=(12, 2, 5000))
    extra = rng.integers(65536, size=(1048576, 5), dtype="i")
    extra[:, 4] = offset + extra[:, 4] % 64
    assert offset + 64 < 255

    def apply(a, predict=False):
        global writes
        out = np.empty(len(a), "i") if predict else None
        if not predict:
            writes += len(a)
        fn(
            table.ctypes.data,
            k,
            a.ctypes.data,
            len(a),
            out.ctypes.data if predict else None,
        )
        return out

    def check(stage, m=0):
        def acc(a):
            return round(np.mean(apply(a, True) == a[:, 4]) * 100, 4)

        pred = apply(test[-1], True) - base
        c = np.zeros(5000, int)
        ok = c == 0
        s = []
        for i, (a, b) in enumerate(digits, 1):
            p = pred[(10 * a + b) * 2 + c]
            ok &= p == a + b + c
            c = (p >= 10).astype(int)
            if i in (2, 6, 12):
                s.append(round(100 * ok.mean(), 3))
        writer.writerow(
            [
                seed,
                k,
                mode,
                epoch,
                stage,
                writes,
                np.count_nonzero(table[:65536, 0, 1]),
                *map(acc, test),
                *s,
                *(
                    [
                        acc(extra[:m]) if pressure else acc(extra[:8192]),
                        0 if pressure else acc(extra[m - 8192 : m]),
                    ]
                    if m
                    else ["", ""]
                ),
            ]
        )
        f.flush()

    alltrain = np.vstack(train)
    if pressure:

        for k in [1, 4]:
            for m in [65536, 131072, 1048576]:
                table = np.zeros((66048, k, 2), "uint16")
                writes = 0
                rand = np.random.default_rng(seed)
                mode = "pre" + str(m)
                for epoch in range(1, 4):
                    apply(rand.permutation(alltrain))
                check("base")
                apply(extra[:m])
                check("load", m)
                mode = "mix" + str(m)
                for epoch in range(1, 4):
                    apply(rand.permutation(np.vstack([alltrain, extra[:m]])))
                    check("mixed", m)
        continue
    for k in [1, 4]:
        for mode in ["ordered", "mixed", "replay", "extra_ordered"]:
            table = np.zeros((66048, k, 2), "uint16")
            writes = 0
            rand = np.random.default_rng(seed)
            for epoch in range(1, 4):
                seq = rand.permutation(alltrain) if mode == "mixed" else alltrain
                start = 0
                for name, t in zip(names, train):
                    chunk = seq[start : start + len(t)]
                    if mode in ["replay", "extra_ordered"] and start:
                        pool = seq[:start] if mode == "replay" else chunk
                        chunk = rand.permutation(
                            np.vstack(
                                [
                                    chunk,
                                    pool[rand.integers(len(pool), size=len(t) // 4)],
                                ]
                            )
                        )
                    apply(chunk)
                    start += len(t)
                    check(name if mode != "mixed" else str(start))
                check("end")
            if mode != "ordered":
                continue
            prev = 0
            for m in [8192, 16384, 32768, 65536, 131072, 262144, 524288, 1048576]:
                apply(extra[prev:m])
                check("load", m)
                prev = m
            for epoch in range(1, 4):
                apply(alltrain)
                check("restored", m)
                apply(extra)
                check("reloaded", m)
            mode = "mixed_recovery"
            combined = np.vstack([alltrain, extra])
            for epoch in range(1, 4):
                apply(rand.permutation(combined))
                check("mixed_again", m)
