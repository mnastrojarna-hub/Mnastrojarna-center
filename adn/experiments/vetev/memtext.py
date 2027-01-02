"""Series G12, second stage: a language model trained from nothing on real text, with exact or coarse weights, with a
memory of text or without it (docs/15-adn-r-vyzkumna-vetev.md, chapter 20).

The question: does a network that has a memory of text at hand, in training and in use, bear coarser weights than
the same network without the memory?  The main number is the price of coarse weights (bits of the coarse network
minus bits of the exact one) with the memory against the same price without it.

Taken over as known (not measured again): a network trained with looked-up text in its input (RETRO, in-context
retrieval), coarse weights trained from the first step.  New: the two together.

The text: WikiText-103 in 4096 word pieces (prep.py), laid out in blocks of 512 pieces.
  the body    all but the last `fresh` pieces.  Every 16th block of it is HELD: never trained on, never in the memory.
  the memory  the rest of the body, cut into chunks of 32 pieces.  It holds the other parts of every article.
  fresh       the last `fresh` pieces: never trained on; blocks in turn written into the memory / tested.

A window: 128 own pieces; the first 32 are the query and are not scored, the next 96 are the targets.  In front of
them stand the 128 pieces that come before them in their own text, for every network.  In front of those
  memory=1   the two chunks of the memory most alike the query, each with the 32 pieces that follow it (2 x 64 pieces)
  memory=0   128 still earlier pieces of the own text
so both kinds read 384 pieces and compute the same: the one difference is what fills the first 128 places.  The loss
and every measure count the 96 targets only.
A neighbour never comes from closer than 512 pieces to its window (it never shows the window's own text), in training
and in every test alike; farther parts of the same article may come.

Looking up (the same for every network): every chunk is a sum of random vectors of its pieces and pairs of pieces,
weighted by how rare they are; the 48 nearest chunks by that vector are then put in order by the exact weighted
overlap of pieces with the query.

Tested texts (json of a run; bits per target piece, fewer is better):
  known   windows in the held blocks: articles whose other parts were trained on and lie in the memory   (the main one)
  test    the test text of WikiText-103: articles never seen, not in the memory
  fresh   the text never trained on, with the memory as it was, and (written) with half of it written into the memory
  seen    a sample of training windows (how much of the trained text the weights hold)
For each: all targets; windows whose targets share a run of 8 pieces with their neighbours (overlap) and the others
(apart); rare and common pieces, with the share guessed right; the first 32 targets and the later 64; with random
neighbours (does the network read its memory); megabytes of the network.

Usage: memtext.py near  DATA_DIR [pieces=N fresh=F dim=D]       -> DATA_DIR/near.npz (neighbours of every window)
       memtext.py train DATA_DIR OUT_DIR NAME [memory=0|1 tokens=M batch=B lr=R seed=S + the keys of net.py]
       memtext.py table OUT_DIR                                  -> the table of the runs and the limits
`tokens` = millions of target pieces read.  Environment: THREADS = processor threads (default 4).
"""

import glob, json, math, os, sys, time
import numpy as np
import torch as t
import torch.nn.functional as F

import net

C, OWN, HEAD, NEAR = 32, 128, 32, 2  # a chunk; the own part of a window; its query; neighbours a window
SPAN, STEP = 2 * C, OWN - HEAD  # a neighbour with what follows it; targets a window
BACK = OWN  # the earlier text of its own that every window reads
CTX = NEAR * SPAN + BACK + OWN
NEARBY, CAND, RUN, BLOCK, HASH = 512, 48, 8, 512, 1 << 18  # NEARBY: no neighbour from closer to its window than this
HELD, KNOWN, SEEN = 16, 6000, 4000  # every 16th block of the body is held; windows tested of the held text and of the trained text
MARKS = (2.5, 5, 10, 20, 40, 80, 120, 160, 320)
DEFAULT = dict(net.DEFAULT, memory=1, tokens=5.0, batch=64, lr=1e-3, warm=500)
net.CTX = CTX  # the network of net.py with windows of 384 pieces


def device():
    return "cuda" if t.cuda.is_available() else "cpu"


def pairs(x):
    """a number below HASH for every pair of neighbouring pieces"""
    return ((x[..., :-1].long() * net.VOCAB + x[..., 1:].long()) * 2654435761 % (1 << 32)) >> 14


def own_starts(lo, hi):
    """starts of the own parts of the windows of a text between lo and hi (256 pieces must stand before each)"""
    return np.arange(lo + BACK + OWN, hi - OWN + 1, STEP, dtype=np.int64)


def held(at):
    """is the piece at this place of the body in a held block"""
    return (at // BLOCK) % HELD == HELD - 1


def body_windows(hold):
    """-> own starts of the training windows (nothing of a window, its earlier text included, lies in a held block) and
    of the windows inside the held blocks (their earlier text included), an even sample of at most KNOWN of them"""
    s = own_starts(0, hold)
    trained = s[~held(s - BACK - OWN) & ~held(s + OWN - 1)]
    first = np.arange(HELD - 1, hold // BLOCK, HELD, dtype=np.int64) * BLOCK
    known = (first[:, None] + BACK + OWN + STEP * np.arange((BLOCK - BACK - 2 * OWN) // STEP + 1)[None]).reshape(-1)
    return trained, known[:: max(1, math.ceil(len(known) / KNOWN))]


def fresh_blocks(hold, n):
    """the text never trained on, in blocks: -> positions of the chunks written into the memory (even blocks) and the
    starts of the tested windows (odd blocks)"""
    written, tested = [], []
    for b, at in enumerate(range(hold, n - BLOCK + 1, BLOCK)):
        if b % 2 == 0:
            written += [at + C * k for k in range((BLOCK - SPAN) // C + 1)]
        else:
            tested += [at + STEP * k for k in range((BLOCK - OWN) // STEP + 1)]
    return np.array(written, np.int64), np.array(tested, np.int64)


class Finder:
    """the memory of chunks and the search in it"""

    def __init__(self, text, hold, dim, dev, room=0):
        """room: chunks that will be written into the memory later (the text never trained on)"""
        self.dev, self.text = dev, t.from_numpy(text.astype(np.int64)).to(dev)
        base = self.text[:hold]
        self.w1 = t.log1p(hold / (t.bincount(base, minlength=net.VOCAB).float() + 1))
        self.w2 = t.log1p(hold / (t.bincount(pairs(base), minlength=HASH).float() + 1))
        g = t.Generator().manual_seed(0)
        kind = t.float16 if dev == "cuda" else t.float32
        self.r1 = t.randn(net.VOCAB, dim, generator=g).to(dev, kind)
        self.r2 = t.randn(HASH, dim, generator=g).to(dev, kind)
        self.base = (hold - SPAN) // C + 1  # chunks of the body: chunk i begins at piece C * i
        self.places = t.zeros(self.base + room, dtype=t.long, device=dev)
        self.keys, self.n = t.zeros(self.base + room, dim, device=dev, dtype=kind), 0
        self.add(t.arange(self.base) * C)
        at = t.arange(self.base, device=dev) * C  # a chunk that shows held text (itself or what follows it) is not in the memory
        self.dead = t.zeros(self.base + room, dtype=t.bool, device=dev)
        self.dead[: self.base] = held(at) | held(at + SPAN - 1)
        self.keys[: self.base][self.dead[: self.base]] = 0

    def vectors(self, x):
        """chunks (rows of 32 pieces) -> their vectors, of length one"""
        q = pairs(x)
        v = (self.r1[x] * self.w1[x][..., None].to(self.r1.dtype)).sum(1) + (self.r2[q] * self.w2[q][..., None].to(self.r1.dtype)).sum(1)
        return F.normalize(v.float(), dim=1).to(self.r1.dtype)

    @t.no_grad()
    def add(self, places):
        places = places.to(self.dev)
        for a in range(0, len(places), 2048):
            p = places[a : a + 2048]
            self.keys[self.n + a : self.n + a + len(p)] = self.vectors(self.text[p[:, None] + t.arange(C, device=self.dev)])
        self.places[self.n : self.n + len(places)] = places
        self.n += len(places)

    def exact(self, query, cand):
        """the weighted overlap of pieces (cosine) of every query with its candidates"""
        q = t.zeros(len(query), net.VOCAB, device=self.dev).scatter_add_(1, query, self.w1[query])
        out = []
        for a in range(0, cand.shape[1], 16):  # in parts: a table of pieces for every candidate is large
            c = t.zeros(len(query), cand[:, a : a + 16].shape[1], net.VOCAB, device=self.dev).scatter_add_(2, cand[:, a : a + 16], self.w1[cand[:, a : a + 16]])
            out.append((q[:, None] * c).sum(2) / (q.norm(dim=1)[:, None] * c.norm(dim=2)).clamp(min=1e-8))
        return t.cat(out, 1)

    @t.no_grad()
    def find(self, starts, text=None, batch=256):
        """own starts of windows in `text` (default: the text of the memory itself) -> places of their two neighbours in
        the memory (best first) and how alike they are.  For windows of the memory's own text no neighbour comes from
        closer than NEARBY pieces."""
        own = text is None
        text = self.text if own else text
        found, alike, span = [], [], t.arange(2 * NEARBY // C, device=self.dev)
        for a in range(0, len(starts), batch):
            s = t.from_numpy(starts[a : a + batch]).to(self.dev)
            query = text[s[:, None] + t.arange(HEAD, device=self.dev)]
            score = self.vectors(query) @ self.keys[: self.n].T
            if own:  # the chunks of the body that lie nearby, by their number
                score.scatter_(1, ((s[:, None] - NEARBY) // C + 1 + span).clamp(0, self.base - 1), -1e4)
                if self.n > self.base:  # and the written chunks that lie nearby, by their place
                    score[:, self.base : self.n].masked_fill_((self.places[self.base : self.n][None] - s[:, None]).abs() < NEARBY, -1e4)
            index = score.topk(CAND, dim=1).indices
            cand = self.places[index]
            exact = self.exact(query, self.text[cand[..., None] + t.arange(C, device=self.dev)])
            exact[self.dead[index]] = -1  # held text never comes
            if own:
                exact[(cand - s[:, None]).abs() < NEARBY] = -1
            order = exact.sort(dim=1, descending=True)
            cand = cand.gather(1, order.indices)
            second = ((cand - cand[:, :1]).abs() >= SPAN).float().argmax(1)  # the best that does not lie over the first
            second = t.where(second == 0, t.ones_like(second), second)
            rows = t.arange(len(s), device=self.dev)
            assert float(order.values[rows, second].min()) > -1, "a window got a neighbour that may not come"
            found.append(t.stack([cand[:, 0], cand[rows, second]], 1).cpu())
            alike.append(t.stack([order.values[:, 0], order.values[rows, second]], 1).cpu())
        return t.cat(found).numpy(), t.cat(alike).numpy().astype(np.float32)


def overlap(text, memory_text, starts, near):
    """True where the targets of a window share a run of RUN pieces with its neighbours"""
    out = np.zeros(len(starts), bool)
    grams = lambda x: {tuple(x[i : i + RUN]) for i in range(len(x) - RUN + 1)}
    for i, (s, ps) in enumerate(zip(starts, near)):
        seen = set().union(*[grams(memory_text[p : p + SPAN].tolist()) for p in ps])
        out[i] = bool(seen & grams(text[s + HEAD : s + OWN].tolist()))
    return out


def make_near(data_dir, args):
    c = dict(pieces=0, fresh=2_000_000, dim=1024)
    c.update({k: int(v) for k, v in (a.split("=") for a in args)})
    train = np.load(f"{data_dir}/train.npy", mmap_mode="r")
    train = np.asarray(train[: c["pieces"]] if c["pieces"] else train)
    hold, began = (len(train) - c["fresh"]) // (BLOCK * HELD) * BLOCK * HELD, time.time()
    written, tested = fresh_blocks(hold, len(train))
    finder = Finder(train, hold, c["dim"], device(), room=len(written))
    out = dict(hold=hold, pieces=len(train), dim=c["dim"])
    trained, known = body_windows(hold)
    out["train_starts"] = trained
    out["train_near"], alike = finder.find(trained)
    live = int((~finder.dead[: finder.base]).sum())
    print(f"train: {len(trained)} windows, {live} chunks in the memory ({finder.base - live} show held text and are left out), "
          f"mean likeness of the best neighbour {alike[:, 0].mean():.3f}, seconds {time.time() - began:.0f}", flush=True)
    out["seen_pick"] = np.sort(np.random.default_rng(0).choice(len(trained), size=min(SEEN, len(trained)), replace=False))
    out["known_starts"] = known
    out["known_near"], alike = finder.find(known)
    out["known_overlap"] = overlap(train, train, known, out["known_near"])
    gap = np.abs(out["known_near"] - known[:, None])
    print(f"known: {len(known)} windows in held blocks, likeness {alike[:, 0].mean():.3f}, with overlap {100 * out['known_overlap'].mean():.1f} %, "
          f"best neighbour within 16384 pieces (the same article, most likely) {100 * (gap[:, 0] < 16384).mean():.1f} %", flush=True)
    for part in ("valid", "test"):
        text = np.load(f"{data_dir}/{part}.npy")
        s = own_starts(0, len(text))
        near, alike = finder.find(s, text=t.from_numpy(text.astype(np.int64)).to(finder.dev))
        out[f"{part}_starts"], out[f"{part}_near"] = s, near
        out[f"{part}_overlap"] = overlap(text, train, s, near)
        print(f"{part}: {len(s)} windows, likeness {alike[:, 0].mean():.3f}, with overlap {100 * out[f'{part}_overlap'].mean():.1f} %", flush=True)
    out["fresh_starts"] = tested
    out["fresh_near"], alike = finder.find(tested)
    out["fresh_overlap"] = overlap(train, train, tested, out["fresh_near"])
    finder.add(t.from_numpy(written))
    out["freshplus_near"], alike2 = finder.find(tested)
    out["freshplus_overlap"] = overlap(train, train, tested, out["freshplus_near"])
    print(f"fresh: {len(tested)} windows, {len(written)} chunks written; likeness {alike[:, 0].mean():.3f} -> {alike2[:, 0].mean():.3f}; "
          f"neighbours from the written text {100 * (out['freshplus_near'] >= hold).mean():.1f} %; with overlap {100 * out['fresh_overlap'].mean():.1f} % -> "
          f"{100 * out['freshplus_overlap'].mean():.1f} %; seconds {time.time() - began:.0f}", flush=True)
    for name in ("train", "known", "fresh", "freshplus"):  # the rules of the layout, checked on what was found
        starts = out["fresh_starts"] if name.startswith("fresh") else out[f"{name}_starts"]
        near = out[f"{name}_near"]
        assert (np.abs(near - starts[:, None]) >= NEARBY).all(), f"{name}: a neighbour lies too near its window"
        inside = near < hold
        assert not (held(near[inside]) | held(near[inside] + SPAN - 1)).any(), f"{name}: a neighbour shows held text"
    for name in ("valid", "test"):
        assert not (held(out[f"{name}_near"]) | held(out[f"{name}_near"] + SPAN - 1)).any(), f"{name}: a neighbour shows held text"
    assert not (held(trained - BACK - OWN) | held(trained + OWN - 1)).any() and held(known - BACK - OWN).all() and held(known + OWN - 1).all()
    print("layout checked: no neighbour nearer than 512 pieces, none shows held text, no training window touches held text", flush=True)
    np.savez(f"{data_dir}/near.npz", **out)


def rows(train, text, starts, near, memory):
    """windows as the network reads them: 384 pieces each"""
    own = np.stack([text[a - BACK - (0 if memory else OWN) : a + OWN] for a in starts]).astype(np.int64)
    if not memory:
        return own
    mem = np.stack([np.concatenate([train[p2 : p2 + SPAN], train[p1 : p1 + SPAN]]) for p1, p2 in near]).astype(np.int64)
    return np.concatenate([mem, own], 1)


def targets(model, x):
    """-> the scores of the 96 targets of every window, and the targets"""
    w = model.words.get()
    return model.hidden(x[:, :-1], w)[:, -STEP:] @ w.T, x[:, -STEP:]


@t.no_grad()
def score(model, train, text, starts, near, memory, dev, batch=64):
    """-> bits of every target (windows x 96), whether it was guessed right, the targets"""
    model.eval()
    bits, right, what = [], [], []
    for a in range(0, len(starts), batch):
        x = t.from_numpy(rows(train, text, starts[a : a + batch], near[a : a + batch], memory)).to(dev)
        logits, y = targets(model, x)
        bits.append((F.cross_entropy(logits.transpose(1, 2), y, reduction="none") / math.log(2)).cpu())
        right.append((logits.argmax(2) == y).cpu())
        what.append(y.cpu())
    model.train()
    return t.cat(bits).numpy(), t.cat(right).numpy(), t.cat(what).numpy()


def train_run(data_dir, out, name, args):
    c = dict(DEFAULT)
    for a in args:
        k, v = a.split("=")
        c[k] = type(DEFAULT[k])(v)
    dev = device()
    t.manual_seed(c["seed"])
    if dev == "cuda":
        t.backends.cuda.matmul.allow_tf32 = t.backends.cudnn.allow_tf32 = True
    train = np.load(f"{data_dir}/train.npy", mmap_mode="r")
    near = np.load(f"{data_dir}/near.npz")
    hold, starts, found = int(near["hold"]), near["train_starts"], near["train_near"]
    texts = dict(valid=np.load(f"{data_dir}/valid.npy"), test=np.load(f"{data_dir}/test.npy"), fresh=train)
    model = net.Net(c).to(dev)
    params = list(model.parameters())
    tables = {id(b.values) for b, _ in model.books()}
    opt = t.optim.AdamW([dict(params=[p for p in params if p.ndim == 2 and id(p) not in tables], weight_decay=0.01),
                         dict(params=[p for p in params if p.ndim != 2 or id(p) in tables], weight_decay=0.0)], lr=c["lr"], betas=(0.9, 0.95))
    steps, first, spent, keep = int(c["tokens"] * 1e6 / (c["batch"] * STEP)), 0, 0.0, f"{out}/{name}.ckpt"
    marks = {int(m * 1e6 / (c["batch"] * STEP)): m for m in MARKS if m < c["tokens"]}
    if os.path.exists(keep):
        saved = t.load(keep, map_location=dev)
        model.load_state_dict(saved["state"])
        opt.load_state_dict(saved["opt"])
        first, spent = saved["step"], saved["seconds"]
    began, log, order, epoch = time.time() - spent, open(f"{out}/{name}.log", "a"), None, -1
    saved_at, every = time.time(), float(os.environ.get("KEEP_SECONDS", 600))  # a copy to continue from, every ten minutes
    for step in range(first, steps):
        if c["group"] and not all(bool(b.on) for b, _ in model.books()):
            model.start_books()  # the coarse weights are on from the first step
        elif c["group"] and step % 2000 == 0:
            model.refresh_books()
        at = np.arange(step * c["batch"], (step + 1) * c["batch"])
        if at[0] // len(starts) != epoch:  # one shuffled order of the windows, the same for every run with the same seed
            epoch = at[0] // len(starts)
            order = np.random.default_rng(c["seed"] + 1000 * epoch).permutation(len(starts))
        pick = np.sort(order[at % len(starts)])
        x = t.from_numpy(rows(train, train, starts[pick], found[pick], c["memory"])).to(dev)
        for group in opt.param_groups:
            group["lr"] = c["lr"] * min(1, (step + 1) / c["warm"]) * (0.1 + 0.9 * 0.5 * (1 + math.cos(math.pi * step / steps)))
        logits, y = targets(model, x)
        loss = F.cross_entropy(logits.transpose(1, 2), y)
        opt.zero_grad(set_to_none=True)
        loss.backward()
        t.nn.utils.clip_grad_norm_(params, 1.0)
        opt.step()
        if step % 200 == 0 or step == steps - 1:
            print(f"step {step} of {steps} loss {loss.item():.4f} seconds {time.time() - began:.0f}", file=log, flush=True)
        if step + 1 in marks:
            bits = score(model, train, texts["valid"], near["valid_starts"], near["valid_near"], c["memory"], dev)[0]
            held_bits = score(model, train, train, near["known_starts"], near["known_near"], c["memory"], dev)[0]
            path = f"{out}/{name}_curve.csv"
            new = not os.path.exists(path)
            with open(path, "a") as f:
                f.write(("million_targets,bits_valid,bits_known,seconds\n" if new else "") + f"{marks[step + 1]},{bits.mean():.4f},{held_bits.mean():.4f},{time.time() - began:.0f}\n")
        if time.time() - saved_at > every and step + 1 < steps:
            t.save(dict(state=model.state_dict(), opt=opt.state_dict(), step=step + 1, seconds=time.time() - began), keep + ".new")
            os.replace(keep + ".new", keep)
            saved_at = time.time()
    seconds = time.time() - began

    count = np.bincount(np.asarray(train[:hold][:: max(1, hold // 20_000_000)]), minlength=net.VOCAB)
    by_count = np.argsort(-count)
    common = np.zeros(net.VOCAB, bool)
    common[by_count[: int(np.searchsorted(np.cumsum(count[by_count]), count.sum() / 2)) + 1]] = True  # the pieces that make half the text
    megabytes, madds = model.bill()
    row = dict(name=name, **c, megabytes=round(megabytes, 3), madds_per_token=int(madds), weights=sum(p.numel() for p in params), seconds=round(seconds), device=dev,
               pieces=int(near["pieces"]), hold=hold, memory_megabytes=round(hold * (HELD - 1) / HELD * 12 / 8e6, 1))  # the memory: its text at 12 bits a piece (its search keys are not counted)
    sets = dict(valid=(texts["valid"], near["valid_starts"], near["valid_near"], near["valid_overlap"]),
                test=(texts["test"], near["test_starts"], near["test_near"], near["test_overlap"]),
                known=(train, near["known_starts"], near["known_near"], near["known_overlap"]),
                seen=(train, starts[near["seen_pick"]], found[near["seen_pick"]], None),
                fresh=(train, near["fresh_starts"], near["fresh_near"], near["fresh_overlap"]),
                written=(train, near["fresh_starts"], near["freshplus_near"], near["freshplus_overlap"]))
    for part, (text, s, n, over) in sets.items():
        if part == "written" and not c["memory"]:
            continue  # without the memory nothing changes when text is written into it
        bits, right, what = score(model, train, text, s, n, c["memory"], dev)
        np.save(f"{out}/{name}_{part}.npy", bits.sum(1).astype(np.float32))
        usual = common[what]
        row.update({f"bits_{part}": round(float(bits.mean()), 4),
                    f"bits_{part}_rare": round(float(bits[~usual].mean()), 4), f"bits_{part}_common": round(float(bits[usual].mean()), 4),
                    f"right_{part}_rare": round(100 * float(right[~usual].mean()), 2), f"right_{part}_common": round(100 * float(right[usual].mean()), 2),
                    f"bits_{part}_first": round(float(bits[:, :C].mean()), 4), f"bits_{part}_later": round(float(bits[:, C:].mean()), 4)})
        if over is not None:
            row.update({f"share_overlap_{part}": round(100 * float(over.mean()), 1),
                        f"bits_{part}_overlap": round(float(bits[over].mean()), 4) if over.any() else None,
                        f"bits_{part}_apart": round(float(bits[~over].mean()), 4),
                        f"bits_{part}_apart_rare": round(float(bits[~over][~usual[~over]].mean()), 4)})
            np.save(f"{out}/{name}_{part}_apart.npy", np.where(over, np.nan, bits.sum(1)).astype(np.float32))
        if c["memory"] and part in ("known", "test"):
            chance = np.random.default_rng(1).integers(0, (hold - SPAN) // C, size=n.shape) * C
            chance = np.where(held(chance) | held(chance + SPAN - 1), 0, chance)
            row[f"bits_{part}_random_memory"] = round(float(score(model, train, text, s, chance, 1, dev)[0].mean()), 4)
    t.save(dict(config=c, state=model.state_dict()), f"{out}/{name}.pt")
    json.dump(row, open(f"{out}/{name}.json", "w"))
    if os.path.exists(keep):
        os.remove(keep)
    print(json.dumps(row), flush=True)


def table(out):
    """the runs side by side and the limits L0 to L6 (chapter 20; written before the first run on a card).  The limits
    are read on `known`: the held text of articles whose other parts lie in the memory."""
    import pandas as pd

    runs = {r["name"]: r for r in (json.load(open(p)) for p in sorted(glob.glob(f"{out}/*.json")))}
    if not runs:
        return print("no runs yet")
    form = lambda r: "exact" if not r["group"] else {2: "1 bit", 3: "three values", 4: "2 bits", 16: "4 bits"}.get(r["codes"], f"{r['codes']} values")
    frame = pd.DataFrame([dict(name=r["name"], weights_millions=round(r["weights"] / 1e6, 1), form=form(r), memory=r["memory"], megabytes=r["megabytes"],
                               known=r["bits_known"], known_apart=r["bits_known_apart"], known_rare=r["bits_known_rare"], known_common=r["bits_known_common"],
                               right_rare=r["right_known_rare"], random_memory=r.get("bits_known_random_memory"), first32=r["bits_known_first"], later64=r["bits_known_later"],
                               test=r["bits_test"], seen=r["bits_seen"], fresh=r["bits_fresh"], written=r.get("bits_written"),
                               million_targets=r["tokens"], seed=r["seed"]) for r in runs.values()])
    pd.set_option("display.width", 280)
    print(frame.to_string(index=False))
    frame.to_csv(f"{out}/table.csv", index=False)
    print("==== LIMITS (read on the held text of known articles) ====")
    sizes = sorted({(r["d"], r["layers"], r["seed"], r["tokens"]) for r in runs.values()})

    def get(size, codes, memory):
        hit = [r for r in runs.values() if (r["d"], r["layers"], r["seed"], r["tokens"]) == size and (r["codes"] if r["group"] else 0) == codes and r["memory"] == memory]
        return hit[0] if hit else None

    def paired(a, b, part="known"):
        """mean difference of two runs in bits per target on the same windows, with its 95 % range"""
        d = (np.load(f"{out}/{a['name']}_{part}.npy") - np.load(f"{out}/{b['name']}_{part}.npy")) / STEP
        d = d[~np.isnan(d)]
        return float(d.mean()), 1.96 * float(d.std(ddof=1) / math.sqrt(len(d)))

    for size in sizes:
        x0, x1 = get(size, 0, 0), get(size, 0, 1)
        label = f"d={size[0]} layers={size[1]} seed={size[2]} ({size[3]} million targets)"
        if not (x0 and x1):
            print(f"{label}: the exact pair is not finished")
            continue
        gain = 100 * (x0["bits_known"] - x1["bits_known"]) / x0["bits_known"]
        print(f"{label}\n  L0 (the memory works here: the exact network with the memory needs at least 2 % fewer bits): {'met' if gain >= 2 else 'NOT met'}. "
              f"{x0['bits_known']} -> {x1['bits_known']} bits a target ({gain:.1f} % fewer); with random neighbours {x1.get('bits_known_random_memory')}")
        print(f"    beside it, without limits: new articles that are not in the memory (test) {x0['bits_test']} -> {x1['bits_test']}; trained text (seen) {x0['bits_seen']} -> {x1['bits_seen']}")
        if gain < 2:
            print("    L0 is NOT met: the memory does not work here, so L1 to L6 of this size are NOT READ; the lines below are kept for the record only")
        for codes, what in ((3, "three values"), (2, "1 bit")):
            c0, c1 = get(size, codes, 0), get(size, codes, 1)
            if not (c0 and c1):
                print(f"  {what}: not finished")
                continue
            p0, r0 = paired(c0, x0)
            p1, r1 = paired(c1, x1)
            a0, _ = paired(c0, x0, "known_apart")
            a1, _ = paired(c1, x1, "known_apart")
            print(f"  {what}: the price of coarse weights (bits a target above the exact network): without the memory {p0:.4f} (+-{r0:.4f}), with the memory {p1:.4f} (+-{r1:.4f})")
            print(f"    L1 (the memory lowers the price by at least 30 %): {'met' if p0 > 0 and p1 <= 0.7 * p0 else 'NOT met'}. ratio {p1 / p0 if p0 > 0 else float('nan'):.2f}")
            print(f"    L2 (the coarse network with the memory is as good as the exact one without it): {'met' if c1['bits_known'] <= x0['bits_known'] else 'NOT met'}. "
                  f"{c1['bits_known']} against {x0['bits_known']} bits; megabytes {c1['megabytes']} against {x0['megabytes']} ({x0['megabytes'] / c1['megabytes']:.1f}x smaller)")
            print(f"    L3 (the same on windows without overlap, by at least 15 %): {'met' if a0 > 0 and a1 <= 0.85 * a0 else 'NOT met'}. price without the memory {a0:.4f}, with it {a1:.4f}")
            m_rare, m_common = c0["bits_known_rare"] - c1["bits_known_rare"], c0["bits_known_common"] - c1["bits_known_common"]
            print(f"    L4 (the memory carries the facts: it saves at least twice as many bits on rare pieces as on common ones): {'met' if m_rare >= 2 * m_common and m_rare > 0 else 'NOT met'}. "
                  f"rare {m_rare:.4f}, common {m_common:.4f}; rare pieces right {c0['right_known_rare']} % -> {c1['right_known_rare']} %")
            w = 100 * (c1["bits_fresh"] - c1["bits_written"]) / c1["bits_fresh"]
            print(f"    L5 (writing without training: text written into the memory lowers the bits on its own subject by at least 3 %): {'met' if w >= 3 else 'NOT met'}. "
                  f"{c1['bits_fresh']} -> {c1['bits_written']} ({w:.1f} % fewer); the network without the memory {c0['bits_fresh']}; "
                  f"articles that were also trained on (known) {c1['bits_known']}")
            print(f"    beside it, without limits: the price on new articles (test) {c0['bits_test'] - x0['bits_test']:.4f} without the memory, {c1['bits_test'] - x1['bits_test']:.4f} with; "
                  f"on trained text (seen) {c0['bits_seen'] - x0['bits_seen']:.4f} without, {c1['bits_seen'] - x1['bits_seen']:.4f} with; "
                  f"on rare pieces of known articles {c0['bits_known_rare'] - x0['bits_known_rare']:.4f} without, {c1['bits_known_rare'] - x1['bits_known_rare']:.4f} with")
    print("==== ALONG THE CURVE (a look without limits): bits a target on the held text of known articles; the price of coarse weights = coarse minus exact ====")
    curve = lambda r: {float(l.split(",")[0]): float(l.split(",")[2]) for l in open(f"{out}/{r['name']}_curve.csv").read().split()[1:]} if r and os.path.exists(f"{out}/{r['name']}_curve.csv") else {}
    for size in sizes:
        x0, x1 = curve(get(size, 0, 0)), curve(get(size, 0, 1))
        for m in sorted(set(x0) & set(x1)):
            line = f"  d={size[0]} after {m:g} million targets: exact {x0[m]:.4f} without the memory, {x1[m]:.4f} with it"
            for codes, what in ((3, "three values"), (2, "1 bit")):
                c0, c1 = curve(get(size, codes, 0)), curve(get(size, codes, 1))
                if m in c0 and m in c1:
                    line += f"; {what}: price {c0[m] - x0[m]:.4f} without, {c1[m] - x1[m]:.4f} with (ratio {(c1[m] - x1[m]) / (c0[m] - x0[m]) if c0[m] > x0[m] else float('nan'):.2f})"
            print(line)
    big = {}
    for size in sizes:  # L6: a small coarse network with the memory against a bigger exact one without it
        for codes in (3, 2):
            c1 = get(size, codes, 1)
            for other in sizes:
                x0 = get(other, 0, 0)
                if c1 and x0 and other[2:] == size[2:] and x0["weights"] > 2 * c1["weights"] and c1["bits_known"] <= x0["bits_known"]:
                    big[size, codes] = max(big.get((size, codes), 0), x0["megabytes"] / c1["megabytes"])
    print("L6 (a coarse network with the memory is as good as an exact network without it that has at least twice the weights): "
          + ("met. megabytes smaller by " + ", ".join(f"{v:.0f}x (d={k[0][0]}, {'three values' if k[1] == 3 else '1 bit'})" for k, v in big.items()) if big else "NOT met (or the bigger network is not finished)"))
    one = next(iter(runs.values()))
    print(f"What this series cannot show: a network of billions of weights; generated text; questions with one right answer. The memory here is "
          f"{one['hold'] * (HELD - 1) / HELD / 1e6:.0f} million pieces of text on the disk ({one['memory_megabytes']:.0f} MB at 12 bits a piece) and is not counted in the "
          f"megabytes of the network: those are the weights that must lie on the card.")


if __name__ == "__main__":
    t.set_num_threads(int(os.environ.get("THREADS", 4)))
    if sys.argv[1] == "near":
        make_near(sys.argv[2], sys.argv[3:])
    elif sys.argv[1] == "train":
        train_run(sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5:])
    else:
        table(sys.argv[2])
