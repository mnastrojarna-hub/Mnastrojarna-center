import re, torch as t, numpy as np, csv, random
from prepare import root

t.set_num_threads(1)


def parse(task, part):
    rng = random.Random(301 + task + 100 * (part == "test"))
    singular = {"cats": "cat", "wolves": "wolf", "mice": "mouse"}

    def word(x):
        return singular.get(x, x)

    for line in (
        next(root.glob(f"qa{task}_*_{part}.txt")).read_text().lower().splitlines()
    ):
        n, s = line.split(" ", 1)
        if n == "1":
            perm = rng.sample(range(20), 20)
            vocab = {}
            edges = []

        def address(x):
            return vocab.setdefault(word(x), perm[len(vocab)])

        words = re.findall("[a-z]+", s.split("\t")[0])
        if "?" in s:
            origin = address(words[2] if task == 15 else words[-1])
            target = address(s.split("\t")[1])
            m = np.zeros((7, 20, 20), "f")
            for i, r, j in edges:
                m[2 * r, i, j] = m[2 * r + 1, j, i] = 1
            m[6] = np.eye(20)
            yield m, origin, target
        else:
            r = 0 if "a" in words else 1 if "afraid" in words else 2
            edges.append((address(words[0]), r, address(words[-1])))


def data(part):
    a, b, c = zip(*(list(parse(15, part)) + list(parse(16, part))))
    return t.tensor(np.array(a)), t.tensor(b), t.tensor(c), t.arange(len(b)) // 1000


def run(gates, m, q, y, job, hard=False):
    a = t.nn.functional.one_hot(q, 20).float()
    for gate in gates.permute(1, 0, 2):
        weights = gate.softmax(1)[job]
        if hard:
            weights = t.nn.functional.one_hot(weights.argmax(1), 7).float()
        a = t.einsum("bi,brij,br->bj", a, m, weights)
    return a


with open("relations.csv", "w") as f:
    w = csv.writer(f)
    w.writerow("seed steps mode qa15 qa16 gate15 gate16".split())
    train = data("train")
    test = data("test")
    for seed in [17, 41, 89]:
        for steps in [1, 2, 3, 4]:
            t.manual_seed(seed)
            gates = t.nn.Parameter(t.randn(2, steps, 7) * 0.08)
            opt = t.optim.Adam([gates], lr=0.12)
            for i in range(160):
                ix = t.randint(2000, (96,))
                batch = [a[ix] for a in train]
                act = run(gates, *batch)
                loss = t.nn.functional.cross_entropy(8 * act, batch[2])
                opt.zero_grad()
                loss.backward()
                opt.step()
            with t.no_grad():
                for hard in [False, True]:
                    val = run(gates, *test, hard=hard)
                    # Ties count as errors.
                    correct = (val.argmax(1) == test[2]) & (
                        (val == val.amax(1, keepdim=True)).sum(1) == 1
                    )
                    w.writerow(
                        [
                            seed,
                            steps,
                            "hard" if hard else "soft",
                            *[int(g.sum()) / 10 for g in correct.chunk(2)],
                            *[
                                "".join(map(str, row))
                                for row in gates.argmax(-1).tolist()
                            ],
                        ]
                    )
                    f.flush()
