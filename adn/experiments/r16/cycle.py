import numpy as np, ctypes as ct, csv, sys

seed = int(sys.argv[1])
fn = ct.CDLL("./grow.so").grow
fn.argtypes = [ct.c_void_p, ct.c_int, ct.c_void_p, ct.c_int, ct.c_void_p, ct.c_void_p]
fn.restype = None
rng = np.random.default_rng(seed)
banks = []
for i in range(3):
    a = rng.integers(16384, size=(65536, 5), dtype="i")
    a[:, :4] += 16384 * i
    a[:, 4] %= 64
    banks.append(a)
f = open("cycle" + str(seed) + ".csv", "w")
writer = csv.writer(f)
writer.writerow(
    "seed policy phase query before after A B C leaves bytes added removed".split()
)


def apply(a, predict=False):
    out = np.empty(len(a), "i") if predict else None
    fn(
        table.ctypes.data,
        4,
        a.ctypes.data,
        len(a),
        out.ctypes.data if predict else None,
        offsets.ctypes.data,
    )
    if predict:
        return (out == a[:, 4]).mean() * 100


for policy in ["keep", "drop", "grace", "uniform"]:
    rand = np.random.default_rng(seed)
    fan = np.ones(65536, "i")
    offsets = np.arange(65537, dtype="i")
    idle = np.zeros(65536, "i")
    table = np.zeros((66048, 4, 2), "uint16")
    for phase, q in enumerate([0, 1, 0, 1, 2, 2, 0, 1], 1):
        a = banks[q]
        before = apply(a, True)
        seen = np.zeros((65536, 64), bool)
        for j in range(4):
            seen[a[:, j], a[:, 4]] = True
        load = seen.sum(1)
        idle += 1
        idle[load > 0] = 0
        target = np.ones(65536, "i")
        for limit in [4, 8, 16, 32]:
            target[load > limit] *= 2
        if policy == "uniform":
            target[:] = 2
        elif policy == "keep":
            target = np.maximum(fan, target)
        elif policy == "grace":
            target = np.where(idle < 2, np.maximum(fan, target), target)
        added = int(np.maximum(target - fan, 0).sum())
        removed = int(np.maximum(fan - target, 0).sum())
        # Compact the real buffer, preserve unchanged cells and parent votes.
        nxt = np.insert(target.cumsum(dtype="i"), 0, 0)
        new = np.zeros((int(nxt[-1]) + 512, 4, 2), "uint16")
        unchanged = np.where(fan == target)[0]
        for width in [1, 2, 4, 8, 16]:
            group = unchanged[fan[unchanged] == width]
            for j in range(width):
                new[nxt[group] + j] = table[offsets[group] + j]
        new[-512:] = table[-512:]
        table = new
        del new
        offsets = nxt
        fan = target
        for _ in range(3):
            apply(rand.permutation(a))
        score = [apply(b, True) for b in banks]
        writer.writerow(
            [
                seed,
                policy,
                phase,
                "ABC"[q],
                before,
                score[q],
                *score,
                int(nxt[-1]),
                table.nbytes + offsets.nbytes + idle.nbytes + fan.nbytes,
                added,
                removed,
            ]
        )
        f.flush()
