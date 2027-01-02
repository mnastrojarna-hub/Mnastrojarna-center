"""The small network of the research branch: a language model trained from nothing with the parts of ADN-R inside it.

What can be switched on (docs/15-adn-r-vyzkumna-vetev.md):
  table=K          every weight is an address into a small table of K values.  One table serves whole rows of a matrix
                   holding at least 1024 weights.  The network keeps an exact hidden copy of each weight; the copy
                   decides which table value the weight points to, the computation uses the table value, and both the
                   copy and the table values are learned (the gradient passes straight through the pointing).
  table_start=S    the share of the training after which the table is switched on (0 = from the first step)
  group=G codes=K parts=M shared=1|0     the chessboard (the owner's form): the weights are cut into groups of G numbers
                   and every group is the sum of M entries of a table, one from each of M lists of K entries.  A group
                   costs M*log2(K) bits of addresses (G=4, K=256, M=1: 2 bits a weight).  shared=1: ONE table for the
                   whole network, every entry stored once and used wherever a group points to it; shared=0: a table
                   per matrix.  Every row of a matrix has its own scale (16 bits), so one table serves matrices of
                   different size of numbers.  As with table=K, the network keeps an exact hidden copy of each weight
                   that decides where the group points; the computation uses the table entries; the copies, the table
                   and the scales are all learned.  G=1, K=3 is "three values of a weight".
  sets=K set_by=each|first|cell   the direction coefficient chosen by the query (series G17; the owner's first idea in
                   its trained form): the stored weights of the middle layer stay one, and each of K learned sets holds a
                   coefficient for every column of its two matrices, so one stored weight has K effective values.  A
                   token's set is chosen by a small learned pointer in every block (each), once by the first block for
                   all blocks (first), or it is given from outside by the memory cell that was read (cell).  set_soft=1
                   mixes the sets by the pointer's weights instead of taking one.  A set costs d + hidden numbers a block.
  groups=G active=A   the middle layer of each block is G groups of neurons; a small learned pointer (G numbers per
                   token) picks A of them and only those are computed.  The pointer is learned with the network; a
                   small extra loss keeps all groups in use.
Depth of training: `tokens` = millions of word pieces read.  The training text is cut into windows of CTX pieces, the
windows are shuffled once (the same order for every variant with the same seed) and read one after another, so up to
the length of the text nothing is read twice.  The learning rate falls along one cosine over the whole run.  Along
the way the validation text is measured after 5, 10, 20, 40, 80 ... million pieces (NAME_curve.csv), which shows
whether a difference between two variants grows or fades as the training gets deeper.  The run saves itself every
500 steps and continues from there when started again.
Bills, per generated token:
  megabytes        16 bits per number, or log2(K) bits per weight + its share of the table, for every matrix
                   (the chessboard: the addresses, 16 bits per row for the scale, and the table once)
  multiply-adds    the matrices of the blocks (of the middle layer only the active share), attention over a full
                   window, the pointer, and the output layer
Thermometer: bits per byte on the test text of WikiText-103 (the whole of it, in windows of CTX pieces; the first
piece of a window is not scored); the bits of every window are saved, so two runs can be compared window by window.

Usage: net.py train DATA_DIR OUT_DIR NAME [key=value ...]     keys: d layers heads hidden groups active table table_start group codes parts shared tokens batch lr seed
       net.py post  DATA_DIR OUT_DIR NAME FROM_NAME MODE [key=value ...]
           MODE = table       a table put on the finished exact network (values fitted to its weights, nothing learned)
                  tuned       the same, then only the table values are learned for `tokens` more pieces (addresses fixed)
                  oracle      a finished dense network computes only the `active` groups (of `groups`) whose output
                              is largest for the token (needs all of them computed first: a ceiling, not a saving)
                  pointer     the same choice made by a pointer learned afterwards on the frozen network (`tokens` pieces)
Environment: THREADS = processor threads for this run (default 4).
"""

import json, math, os, sys, time
import numpy as np
import torch as t
import torch.nn as nn
import torch.nn.functional as F

CTX, VOCAB, MIN_TABLE = 128, 4096, 1024
MARKS = (1, 2.5, 5, 10, 20, 40, 80, 160, 320)  # millions of pieces after which the validation text is measured
DEFAULT = dict(d=128, layers=4, heads=4, hidden=512, groups=0, active=0, table=0, table_start=0.0, group=0, codes=256, parts=1, shared=1, tokens=5.0, batch=32, lr=2e-3, seed=0)


def nearest(x, c):
    """for every row of x the number of the nearest row of c"""
    return (x @ c.T * 2 - (c * c).sum(1)).argmax(1)


class Book(nn.Module):
    """The table of the chessboard: `parts` lists of `codes` entries; an entry is `group` numbers.
    A group of weights is the sum of one entry from each list."""

    def __init__(self, codes, group, parts):
        super().__init__()
        self.values = nn.Parameter(t.zeros(parts, codes, group))
        self.register_buffer("on", t.zeros((), dtype=t.bool))

    @t.no_grad()
    def point(self, x):
        """the addresses of the groups x: the nearest entry of the first list, then of each next list for what is left"""
        idx, rest = [], x
        for c in self.values:
            idx.append(nearest(rest, c))
            rest = rest - c[idx[-1]]
        return idx

    def read(self, idx):
        return sum(c[i] for c, i in zip(self.values, idx))

    @t.no_grad()
    def fit(self, x, rounds=20):
        """the entries fitted to the groups x (the smallest squared error, found by alternating; list after list)"""
        rest, k = x, self.values.shape[1]
        for p in range(len(self.values)):
            c = rest[t.randperm(len(rest), device=x.device)[:k]].clone()
            if len(c) < k:
                c = t.cat([c, t.randn(k - len(c), x.shape[1], device=x.device) * rest.std()])
            for _ in range(rounds):
                i = nearest(rest, c)
                total = t.zeros_like(c).index_add_(0, i, rest)
                count = t.zeros(k, device=x.device).index_add_(0, i, t.ones(len(rest), device=x.device))
                c = t.where(count[:, None] > 0, total / count.clamp(min=1)[:, None], c)
            self.values[p].copy_(c)
            rest = rest - c[nearest(rest, c)]
        self.on.fill_(True)

    @t.no_grad()
    def refresh(self, x):
        """entries that no group points to are moved onto groups (so that no part of the table lies idle); -> how many"""
        rest, moved = x, 0
        for c in self.values:
            i = nearest(rest, c)
            idle = (t.bincount(i, minlength=len(c)) == 0).nonzero()[:, 0]
            if len(idle):
                c[idle] = rest[t.randperm(len(rest), device=x.device)[: len(idle)]]
                moved += len(idle)
                i = nearest(rest, c)
            rest = rest - c[i]
        return moved


class Mat(nn.Module):
    """A matrix of weights, optionally read through tables of K values, or through the table of the chessboard."""

    def __init__(self, rows, cols, k, std=0.02, book=None, own=None):
        """book: the table shared by the whole network; own = (codes, group, parts): a table of this matrix alone"""
        super().__init__()
        self.weight = nn.Parameter(t.randn(rows, cols) * std)
        self.k, self.on, self.fixed = k, False, None
        if k:
            per = max(1, math.ceil(MIN_TABLE / cols))  # whole rows per table
            assert rows % per == 0, (rows, cols)
            self.tables = rows // per
            self.values = nn.Parameter(t.zeros(self.tables, k))
        self.shared = [book] if book is not None else []  # in a list: a shared table is not this matrix's own parameter
        if own:
            self.own = Book(*own)
        if self.book() is not None:
            assert not k and cols % self.book().values.shape[2] == 0, (rows, cols)
            self.scale = nn.Parameter(t.ones(rows))

    def book(self):
        return self.shared[0] if self.shared else getattr(self, "own", None)

    def groups(self):
        """the hidden copies of the weights, cut into the groups the table is addressed by"""
        return self.weight.reshape(-1, self.book().values.shape[2])

    @t.no_grad()
    def level(self, size):
        """before the table is switched on: every row gets its scale (its size of numbers against `size`, the usual
        size in all the matrices of the table) and the hidden copy is divided by it.  The hidden copies keep the
        size the weights had, so the training moves them as fast as it moves the weights of an exact network."""
        self.scale.copy_((self.weight.pow(2).mean(1).sqrt() / size).clamp(min=1e-8))
        self.weight.div_(self.scale[:, None])

    def bits(self):
        n, book = self.weight.numel(), self.book()
        if book is not None and bool(book.on):
            parts, codes, group = book.values.shape
            return n / group * parts * math.log2(codes) + 16 * len(self.scale) + (16 * book.values.numel() if not self.shared else 0)
        return n * 16 if not self.on else n * math.log2(self.k) + self.values.numel() * 16

    def where(self, x, c):
        return t.searchsorted(((c[:, 1:] + c[:, :-1]) / 2).contiguous(), x.contiguous())

    @t.no_grad()
    def fit(self, rounds=25):
        """table values fitted to the current weights (the smallest squared error, found by alternating)"""
        x = self.weight.reshape(self.tables, -1)
        c = t.quantile(x, (t.arange(self.k, device=x.device) + 0.5) / self.k, dim=1).T.contiguous()
        for _ in range(rounds):
            idx = self.where(x, c)
            total = t.zeros_like(c).scatter_add_(1, idx, x)
            count = t.zeros_like(c).scatter_add_(1, idx, t.ones_like(x))
            c = t.where(count > 0, total / count.clamp(min=1), c).sort(dim=1).values
        self.values.copy_(c)
        self.on = True

    @t.no_grad()
    def fix(self):
        """addresses frozen as they are now; from here only the table values can change"""
        c = self.values.sort(dim=1).values
        self.values.copy_(c)
        self.fixed = self.where(self.weight.reshape(self.tables, -1), c)

    def get(self):
        book = self.book()
        if book is not None and bool(book.on):
            x = self.groups()
            q = book.read(book.point(x.detach()))
            return (q + x - x.detach()).reshape(self.weight.shape) * self.scale[:, None]
        if not self.on:
            return self.weight
        if self.fixed is not None:
            return self.values.gather(1, self.fixed).reshape(self.weight.shape)
        x = self.weight.reshape(self.tables, -1)
        c = self.values.sort(dim=1).values
        q = c.gather(1, self.where(x.detach(), c.detach()))
        return (q + x - x.detach()).reshape(self.weight.shape)


class Block(nn.Module):
    def __init__(self, c, **book):
        super().__init__()
        d, h, k = c["d"], c["hidden"], c["table"]
        self.c, self.n1, self.n2 = c, nn.LayerNorm(d), nn.LayerNorm(d)
        self.qkv, self.proj = Mat(3 * d, d, k, **book), Mat(d, d, k, 0.02 / math.sqrt(2 * c["layers"]), **book)
        self.w1, self.w2, self.b1 = Mat(h, d, k, **book), Mat(d, h, k, 0.02 / math.sqrt(2 * c["layers"]), **book), nn.Parameter(t.zeros(h))
        self.pointer = nn.Parameter(t.randn(max(c["groups"], 1), d) * 0.02)
        self.mode, self.fill, self.extra = "learned" if c["groups"] else "dense", 0.0, 0.0
        if c.get("sets"):
            assert not c["groups"], "the direction coefficient is written for the dense middle layer"
            self.set_gain = nn.Parameter(t.zeros(c["sets"], d + h))  # coefficient = 1 + this: all sets start as the stored weights
            if c.get("set_by", "each") != "cell":
                self.set_pointer = nn.Parameter(t.randn(c["sets"], d) * 0.02)

    def choose(self, x):
        """tokens x sets: the set of each token.  One set a token; the gradient passes as if the choice were soft."""
        soft = F.softmax(x @ self.set_pointer.T, dim=1)
        used = t.bincount(soft.detach().argmax(1), minlength=soft.shape[1]).to(soft.dtype) / len(soft)
        self.extra = soft.shape[1] * (used * soft.mean(0)).sum()  # small when the tokens are spread over the sets (the loss may add it)
        if self.c.get("set_soft"):
            return soft
        return F.one_hot(soft.argmax(1), soft.shape[1]).to(soft.dtype) + soft - soft.detach()

    def attention(self, x):
        b, n, d = x.shape
        q, k, v = ((x @ self.qkv.get().T).reshape(b, n, 3, self.c["heads"], -1).permute(2, 0, 3, 1, 4))
        y = F.scaled_dot_product_attention(q, k, v, is_causal=True)
        return y.transpose(1, 2).reshape(b, n, d) @ self.proj.get().T

    def middle(self, x, pick=None):
        """x: tokens x width; pick: tokens x sets (the direction coefficient), or None"""
        w1, w2, g, a = self.w1.get(), self.w2.get(), self.c["groups"], self.c["active"]
        if pick is not None:  # the same stored weights, their columns multiplied by the coefficients of the chosen set
            gain = 1 + pick @ self.set_gain
            return (F.gelu((x * gain[:, : x.shape[1]]) @ w1.T + self.b1) * gain[:, x.shape[1] :]) @ w2.T
        if self.mode == "dense":
            return F.gelu(x @ w1.T + self.b1) @ w2.T
        size = w1.shape[0] // g
        if self.mode != "learned":  # a dense network, the choice of groups made afterwards
            parts = (F.gelu(x @ w1.T + self.b1).reshape(len(x), g, size).transpose(0, 1) @ w2.T.reshape(g, size, -1)).transpose(0, 1)  # tokens x groups x width
            if self.mode == "collect":  # what each group gives on average: the number a group that is not computed is replaced with
                self.fill = self.fill + parts.mean(0, keepdim=True) / 8
                return parts.sum(1)
            best = (parts - self.fill).norm(dim=2)
            scores = x @ self.pointer.T
            if self.mode == "teach":  # the pointer learns to name the groups whose output matters most
                self.extra = F.binary_cross_entropy_with_logits(scores, t.zeros_like(scores).scatter_(1, best.topk(a, dim=1).indices, 1.0))
                return parts.sum(1)
            keep = t.zeros_like(best).scatter_(1, (best if self.mode == "oracle" else scores).topk(a, dim=1).indices, 1.0)[:, :, None]
            return (parts * keep + self.fill * (1 - keep)).sum(1)
        scores = x @ self.pointer.T
        top = scores.topk(a, dim=1)
        self.seen = top.indices  # tokens x active: the groups picked just now, best first (world3.py reads it)
        gate = F.softmax(top.values, dim=1) * a
        out = x.new_zeros(x.shape)
        for i in range(g):
            hit = top.indices == i
            rows = hit.any(1).nonzero()[:, 0]
            if len(rows):
                h = F.gelu(x[rows] @ w1[i * size : (i + 1) * size].T + self.b1[i * size : (i + 1) * size])
                out = out.index_add(0, rows, (h @ w2[:, i * size : (i + 1) * size].T) * (gate * hit)[rows].sum(1, keepdim=True))
        used = t.bincount(top.indices.reshape(-1), minlength=g).to(x.dtype) / top.indices.numel()  # on the device of x (a card)
        self.extra = g * (used * F.softmax(scores, dim=1).mean(0)).sum()
        return out

    def forward(self, x, pick=None):
        """-> the output, and the choice of sets made here (None when it was given or there are no sets)"""
        x = x + self.attention(self.n1(x))
        y, chosen = self.n2(x).reshape(-1, x.shape[2]), None
        if pick is None and hasattr(self, "set_pointer"):
            pick = chosen = self.choose(y)
        self.picked = pick
        return x + self.middle(y, pick).reshape(x.shape), chosen


class Net(nn.Module):
    def __init__(self, c):
        super().__init__()
        self.c = c
        shape = (c.get("codes", 256), c.get("group", 0), c.get("parts", 1))
        self.book = Book(*shape) if shape[1] and c.get("shared", 1) else None  # one table for the whole network
        book = dict(book=self.book, own=shape if shape[1] and not c.get("shared", 1) else None)
        self.words, self.place = Mat(VOCAB, c["d"], c["table"], **book), nn.Parameter(t.randn(CTX, c["d"]) * 0.02)
        self.blocks, self.norm = nn.ModuleList(Block(c, **book) for _ in range(c["layers"])), nn.LayerNorm(c["d"])
        self.cells = None  # set_by=cell: a function ids -> the memory cell of every token (-1: none), given by the world
        if c.get("sets") and c.get("set_by", "each") == "first":
            for b in self.blocks[1:]:
                del b.set_pointer

    def mats(self):
        return [m for m in self.modules() if isinstance(m, Mat)]

    def books(self):
        """[(table, the matrices that read through it)]"""
        if self.book is not None:
            return [(self.book, self.mats())]
        return [(m.own, [m]) for m in self.mats() if hasattr(m, "own")]

    @staticmethod
    def sample(mats, most=400_000):
        x = t.cat([m.groups() for m in mats]).detach()
        return x if len(x) <= most else x[t.randperm(len(x), device=x.device)[:most]]

    @t.no_grad()
    def start_books(self):
        """switches the chessboard on: rows get their scales, the table is fitted to the weights as they are now"""
        for book, mats in self.books():
            size = t.cat([m.weight.reshape(-1) for m in mats]).pow(2).mean().sqrt()
            for m in mats:
                m.level(size)
            book.fit(self.sample(mats))

    @t.no_grad()
    def refresh_books(self):
        return sum(book.refresh(self.sample(mats)) for book, mats in self.books() if bool(book.on))

    def hidden(self, ids, w=None):
        w = self.words.get() if w is None else w
        x = w[ids] + self.place[: ids.shape[1]]
        pick, first = None, self.c.get("sets") and self.c.get("set_by", "each") == "first"
        if self.c.get("sets") and self.c.get("set_by", "each") == "cell":
            cell = self.cells(ids).reshape(-1)
            pick = F.one_hot(cell.clamp(min=0), self.c["sets"]).to(x.dtype) * (cell >= 0)[:, None]
        for b in self.blocks:
            x, chosen = b(x, pick)
            if first and pick is None:
                pick = chosen  # the first block chooses for all the blocks
        return self.norm(x)

    def forward(self, ids):
        w = self.words.get()
        return self.hidden(ids, w) @ w.T

    def bill(self):
        """megabytes and multiply-adds per token"""
        c, sparse = self.c, self.blocks[0].mode != "dense"
        tabled = {id(p) for m in self.mats() for p in m.parameters()} | {id(b.pointer) for b in self.blocks}
        plain = sum(p.numel() for p in self.parameters() if id(p) not in tabled)
        bits = sum(m.bits() for m in self.mats()) + 16 * (plain + (c["layers"] * c["groups"] * c["d"] if sparse else 0))
        share = c["active"] / c["groups"] if sparse else 1.0
        per_block = 4 * c["d"] ** 2 + 2 * CTX * c["d"] + 2 * c["d"] * c["hidden"] * share + (c["groups"] * c["d"] if sparse else 0)
        sets = c.get("sets", 0)  # choosing a set (a pointer of sets x d where there is one) and multiplying by its coefficients
        pointers = sum(hasattr(b, "set_pointer") for b in self.blocks)
        return bits / 8e6, c["layers"] * per_block + VOCAB * c["d"] + (pointers * sets * c["d"] + c["layers"] * (c["d"] + c["hidden"]) if sets else 0)


def batches(data, batch, first, steps, seed):
    """windows of the training text in one shuffled order; past the end of the text a new order begins"""
    windows, rng, order, epoch = (len(data) - 1) // CTX, None, None, -1
    for step in range(first, steps):
        at = []
        for i in range(step * batch, (step + 1) * batch):
            if i // windows != epoch:
                epoch = i // windows
                order = np.random.default_rng(seed + 1000 * epoch).permutation(windows)
            at.append(order[i % windows] * CTX)
        x = t.from_numpy(np.stack([data[a : a + CTX + 1] for a in at]).astype(np.int64))
        yield step, x[:, :-1], x[:, 1:]


@t.no_grad()
def measure(model, ids, n_bytes):
    """-> bits per byte and the bits of every window"""
    model.eval()
    usable = len(ids) // CTX * CTX
    x = t.from_numpy(ids[:usable].astype(np.int64)).reshape(-1, CTX)
    bits = t.cat([F.cross_entropy(model(x[a : a + 64][:, :-1]).transpose(1, 2), x[a : a + 64][:, 1:], reduction="none").sum(1) for a in range(0, len(x), 64)]) / math.log(2)
    model.train()
    return float(bits.sum()) / (n_bytes * (CTX - 1) * len(x) / len(ids)), bits.numpy()


def learn(model, params, data, c, log, seed=0, on_step=None, curve=None, keep=None):
    """curve: (path, validation ids, validation bytes); keep: path the run saves itself to"""
    tables = {id(m.values) for m in model.mats() if m.k}
    decay = [p for p in params if p.ndim == 2 and id(p) not in tables]
    rest = [p for p in params if p.ndim != 2 or id(p) in tables]
    opt = t.optim.AdamW([dict(params=decay, weight_decay=0.01), dict(params=rest, weight_decay=0.0)], lr=c["lr"], betas=(0.9, 0.95))
    steps, first, spent = int(c["tokens"] * 1e6 / (c["batch"] * CTX)), 0, 0.0
    marks = {int(m * 1e6 / (c["batch"] * CTX)): m for m in MARKS if m < c["tokens"]}
    if keep and os.path.exists(keep):
        saved = t.load(keep)
        for m, on in zip(model.mats(), saved["on"]):
            m.on = on
        model.load_state_dict(saved["state"])
        opt.load_state_dict(saved["opt"])
        first, spent = saved["step"], saved["seconds"]
    began = time.time() - spent
    for step, x, y in batches(data, c["batch"], first, steps, c["seed"] + seed):
        if on_step:
            on_step(step)
        rate = c["lr"] * min(1, (step + 1) / 200) * (0.1 + 0.9 * 0.5 * (1 + math.cos(math.pi * step / steps)))
        for group in opt.param_groups:
            group["lr"] = rate
        loss = F.cross_entropy(model(x).transpose(1, 2), y)
        extra = sum(b.extra for b in model.blocks if b.mode in ("learned", "teach"))
        total = extra if model.blocks[0].mode == "teach" else loss + 0.01 * extra
        opt.zero_grad(set_to_none=True)
        total.backward()
        t.nn.utils.clip_grad_norm_(params, 1.0)
        opt.step()
        if step % 200 == 0 or step == steps - 1:
            print(f"step {step} of {steps} loss {float(loss):.4f} extra {float(extra):.4f} seconds {time.time() - began:.0f}", file=log, flush=True)
        if curve and step + 1 in marks:
            bpb, _ = measure(model, curve[1], curve[2])
            new = not os.path.exists(curve[0])
            with open(curve[0], "a") as f:
                f.write(("million_pieces,bpb_valid,seconds\n" if new else "") + f"{marks[step + 1]},{bpb:.4f},{time.time() - began:.0f}\n")
        if keep and (step + 1) % 500 == 0:
            t.save(dict(state=model.state_dict(), opt=opt.state_dict(), step=step + 1, seconds=time.time() - began, on=[m.on for m in model.mats()]), keep + ".new")
            os.replace(keep + ".new", keep)
    return time.time() - began


def finish(model, c, name, out, data_dir, seconds, note=""):
    sizes = json.load(open(f"{data_dir}/sizes.json"))
    megabytes, madds = model.bill()
    row = dict(name=name, **c, megabytes=round(megabytes, 3), madds_per_token=int(madds), seconds=round(seconds), note=note)
    for part in ("valid", "test"):
        row[f"bpb_{part}"], bits = measure(model, np.load(f"{data_dir}/{part}.npy"), sizes[part]["bytes"])
        np.save(f"{out}/{name}_{part}.npy", bits)
    t.save(dict(config=c, state=model.state_dict(), on=[m.on for m in model.mats()]), f"{out}/{name}.pt")
    json.dump(row, open(f"{out}/{name}.json", "w"))
    if os.path.exists(f"{out}/{name}.ckpt"):
        os.remove(f"{out}/{name}.ckpt")
    print(json.dumps(row), flush=True)


def settings(args, base):
    c = dict(base)
    for a in args:
        k, v = a.split("=")
        c[k] = type(DEFAULT[k])(v)
    return c


if __name__ == "__main__":
    kind, data_dir, out, name = sys.argv[1:5]
    t.set_num_threads(int(os.environ.get("THREADS", 4)))
    data = np.load(f"{data_dir}/train.npy", mmap_mode="r")
    valid = (f"{out}/{name}_curve.csv", np.load(f"{data_dir}/valid.npy"), json.load(open(f"{data_dir}/sizes.json"))["valid"]["bytes"])
    log = open(f"{out}/{name}.log", "a")
    if kind == "train":
        c = settings(sys.argv[5:], DEFAULT)
        t.manual_seed(c["seed"])
        model = Net(c)
        switch = int(c["table_start"] * int(c["tokens"] * 1e6 / (c["batch"] * CTX)))

        def on_step(step):
            if c["table"] and step == switch:
                for m in model.mats():
                    m.fit()
            if c["group"] and step >= switch and not all(bool(b.on) for b, _ in model.books()):
                model.start_books()
            elif c["group"] and step > switch and step % 2000 == 0:
                model.refresh_books()

        seconds = learn(model, list(model.parameters()), data, c, log, on_step=on_step, curve=valid, keep=f"{out}/{name}.ckpt")
        finish(model, c, name, out, data_dir, seconds)
    else:
        source, mode = sys.argv[5:7]
        saved = t.load(f"{out}/{source}.pt")
        c = settings(sys.argv[7:], dict(saved["config"], tokens=1.0, lr=1e-3))
        t.manual_seed(c["seed"])
        assert c["table"] if mode in ("table", "tuned") else c["groups"], "give table=K, or groups=G active=A"
        model = Net(c)
        model.load_state_dict({k: v for k, v in saved["state"].items() if not k.endswith("pointer")}, strict=False)
        for m, on in zip(model.mats(), saved["on"]):
            m.on = on
        seconds = 0
        if mode in ("table", "tuned"):
            for m in model.mats():
                m.fit()
                if mode == "tuned":
                    m.fix()
            if mode == "tuned":
                seconds = learn(model, [m.values for m in model.mats()], data, c, log, seed=777)
        else:
            for b in model.blocks:
                b.mode = "collect"
            with t.no_grad():
                for _, x, _ in batches(data, 16, 0, 8, 12345):
                    model(x)
            for b in model.blocks:
                b.mode = "oracle"
            if mode == "pointer":
                for b in model.blocks:
                    b.mode = "teach"
                seconds = learn(model, [b.pointer for b in model.blocks], data, c, log, seed=777)
                for b in model.blocks:
                    b.mode = "pointer"
        finish(model, c, name, out, data_dir, seconds, note=f"{mode} from {source}")
