"""Fresh worlds and initializations for the hypothesis-board comparison."""

from run import *


def route(p, q, path, width):
    board = F.one_hot(q, N).float()
    out = []
    for j, rel in enumerate(path, 1):
        # Flatten (world,domain) for batched reads, keeping each query independent.
        a = p[t.arange(len(q))[:, None], rel]
        board = (board.unsqueeze(-2) @ a).squeeze(-2)
        if width < N:
            v, i = board.topk(width)
            board = t.zeros_like(board).scatter_(-1, i, v)
        if j in (1, 2, 4, 8):
            out.append(board.argmax(-1))
    return t.stack(out)


@t.no_grad()
def measure(m):
    totals = t.zeros(4, 4, dtype=t.float64)
    for x, r, y, q, path in testdata(832015, False):
        prob = votes(m(x), r).softmax(-1)
        answers = []
        a = q
        for j, rel in enumerate(path, 1):
            a = y[t.arange(len(q))[:, None], rel, a]
            if j in (1, 2, 4, 8):
                answers.append(a)
        for i, width in enumerate([1, 2, 4, 32]):
            totals[i] += (
                (route(prob, q, path, width) == t.stack(answers)).double().mean((1, 2))
            )
    return totals / 8


def trial(args):
    m, _, _ = train(*args)
    if args[4] == 20 and args[0] == 64 and args[1] == "grow":
        t.save(m.state_dict(), ROOT / "demo.pt")
    return [[*args, width, *h] for width, h in zip([1, 2, 4, 32], measure(m).tolist())]


if __name__ == "__main__":
    jobs = [
        (d, mode, D, 2, s, 360)
        for d, mode, D in [
            (64, "grow", 8),
            (64, "dense", 0),
            (256, "grow", 8),
            (512, "grow", 8),
            (512, "dense", 8),
            (512, "fixed", 8),
        ]
        for s in range(20, 25)
    ]
    with mp.get_context("fork").Pool(5) as pool, open(ROOT / "board.csv", "w") as f:
        writer = csv.writer(f)
        writer.writerow("d mode D k seed steps board h1 h2 h4 h8".split())
        for batch in pool.imap_unordered(trial, jobs):
            writer.writerows(batch)
            f.flush()
