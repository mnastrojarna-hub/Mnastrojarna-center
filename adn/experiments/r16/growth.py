import sys

pressure = True
import numpy as np, ctypes as ct, csv

fn = ct.CDLL("./grow.so").grow
fn.argtypes = [ct.c_void_p, ct.c_int, ct.c_void_p, ct.c_int, ct.c_void_p, ct.c_void_p]
fn.restype = None
names = "digits fashion activity letters news czech topics add".split()
seed0 = int(sys.argv[1])
f = open(sys.argv[2] + str(seed0) + ".csv", "w")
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
        "leaves",
    ]
)
for seed in [seed0]:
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
            offsets.ctypes.data,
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
                np.count_nonzero(table[:leaves, 0, 1]),
                *map(acc, test),
                *s,
                *(
                    [
                        acc(extra[:m]) if pressure else acc(extra[:8192]),
                        leaves,
                    ]
                    if m
                    else ["", ""]
                ),
            ]
        )
        f.flush()

    alltrain = np.vstack(train)
    k = 4
    for m in ([65536] if sys.argv[2] == "small" else [1048576]):
        combined = np.vstack([alltrain, extra[:m]])
        # One distinct vote per (address, label) from the training set
        hist = np.zeros((65536, 256), dtype=bool)
        for j in range(4):
            hist[combined[:, j], combined[:, 4]] = True
        counts = hist.sum(1)
        fan = np.ones(65536, "i")
        for limit in [4, 8, 16, 32]:
            fan[counts > limit] *= 2
        for mode, split in [
            ("adaptive", fan),
            ("random", np.random.default_rng(seed + 65).permutation(fan)),
            ("fixed16", np.full(65536, 16, "i")),
        ]:
            offsets = np.insert(split.cumsum(dtype="i"), 0, 0)
            leaves = int(offsets[-1])
            table = np.zeros((leaves + 512, k, 2), "uint16")
            writes = 0
            rand = np.random.default_rng(seed)
            for _ in range(3):
                rand.permutation(len(alltrain))
            for epoch in range(1, 6):
                apply(rand.permutation(combined))
                if epoch in (1, 3, 5):
                    check("rebuild", m)
