"""One pair activates three addressable cells. Extrapolate only from training pairs."""

import random, csv
from collections import Counter, defaultdict

N = 1024
OPS = 8


def run(seed, structured, coverage=0.75, noise=0, exceptions=0):
    rng = random.Random(seed)
    offsets = {(g, o): rng.sample(range(1, N), 3) for g in range(8) for o in range(OPS)}
    labels = [x % 8 for x in range(N)]
    if structured == 2:
        random.Random(8000 + seed).shuffle(labels)
    truth = {}
    for x in range(N):
        for op in range(OPS):
            delta = offsets[labels[x], op] if structured else rng.sample(range(1, N), 3)
            truth[x, op] = tuple((x + a) % N for a in delta)
    ex = random.Random(seed + 619)
    for key in truth:
        if ex.random() < exceptions:
            truth[key] = tuple(ex.sample(range(N), 3))
    keys = list(truth)
    rng.shuffle(keys)
    train = {k: truth[k] for k in keys[: int(len(keys) * coverage)]}
    faults = random.Random(seed + 713)
    for k in train:
        if faults.random() < noise:
            train[k] = tuple(faults.sample(range(N), 3))
    groups = defaultdict(Counter)
    for (x, o), dest in train.items():
        groups[x % 8, o][tuple((v - x) % N for v in dest)] += 1
    learned = {k: c.most_common(1)[0][0] for k, c in groups.items()}
    # Infer groups from matching observations, without access to the true group label or group count.
    parent = list(range(N))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    anchor = {}
    for (x, o), dest in train.items():
        key = (o, tuple((v - x) % N for v in dest))
        parent[find(x)] = find(anchor.setdefault(key, x))
    classes = defaultdict(Counter)
    for (x, o), dest in train.items():
        classes[find(x), o][tuple((v - x) % N for v in dest)] += 1
    inferred = {k: c.most_common(1)[0][0] for k, c in classes.items()}
    clean = train.copy()
    for x, o in train:
        key = find(x), o
        votes = classes[key]
        if sum(votes.values()) >= 5 and votes[inferred[key]] >= 0.6 * sum(
            votes.values()
        ):
            clean[x, o] = tuple((x + a) % N for a in inferred[key])
    for depth in (1, 4, 12):
        cases = []
        for _ in range(2000):
            start = rng.randrange(N)
            commands = [(rng.randrange(OPS), rng.randrange(3)) for _ in range(depth)]
            x = start
            missing = False
            for op, port in commands:
                missing |= (x, op) not in train
                result = truth[x, op]
                x = result[port]
            cases.append((start, commands, missing, result))
        for mode in [
            "exact",
            "shared",
            "cache",
            "inferred",
            "inferred_cache",
            "inferred_clean",
        ]:
            cache = {}
            for epoch in (1, 2):
                assigned = right = novel = correct_new = calls = hits = 0
                for x, commands, missing, target in cases:
                    novel += missing
                    for op, port in commands:
                        if (x, op) in train:
                            out = (clean if mode == "inferred_clean" else train)[x, op]
                        elif mode == "exact":
                            break
                        elif (x, op) in cache:
                            out = cache[x, op]
                            hits += 1
                        else:
                            calls += 1
                            if mode.startswith("inferred"):
                                rule = inferred.get((find(x), op))
                                if rule is None:
                                    break
                            else:
                                rule = learned[x % 8, op]
                            out = tuple((x + a) % N for a in rule)
                            if mode in ("cache", "inferred_cache"):
                                cache[x, op] = out
                        x = out[port]
                    else:
                        assigned += 1
                        right += out == target
                        correct_new += missing and out == target
                yield [
                    seed,
                    int(structured),
                    depth,
                    mode,
                    epoch,
                    assigned,
                    right,
                    novel,
                    correct_new,
                    calls,
                    hits,
                    len(cache),
                ]


if __name__ == "__main__":
    with open("chains.csv", "w") as f:
        writer = csv.writer(f)
        writer.writerow(
            "seed structured depth mode epoch answered correct unseen correct_unseen calls hits stored".split()
        )
        for s in range(901, 904):
            for flag in (1, 0, 2):
                writer.writerows(run(s, flag))
