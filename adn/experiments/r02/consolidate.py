"""Non-stationary task. At the end of each episode up to 3 connections per output
may be transferred into a persistent bank of 10. Only past observations are used."""

import torch as t
import csv, random, multiprocessing as mp

t.set_num_threads(1)


def trial(args, slots=3, lifetime=1, change=3):
    d, policy, seed = args
    g = t.Generator().manual_seed(4200 + seed)
    activity = 0.15 + 0.85 * t.rand(d, generator=g)

    def signed(n, exclude):
        indices = t.rand(d, d, generator=g).masked_fill(exclude, -1).topk(n).indices
        return t.zeros(d, d).scatter_(
            1, indices, 2 * t.randint(2, indices.shape, generator=g).float() - 1
        )

    original = signed(8, t.zeros(d, d, dtype=t.bool))
    # Change exactly 4 permanent dependencies per row.
    changed = original.clone().scatter_(1, original.abs().topk(4).indices, 0.0)
    changed += signed(4, original != 0)
    mask = t.zeros(d, d, dtype=t.bool)
    w = t.zeros(d, d)
    evidence = t.zeros_like(w)
    rows = []
    for ep in range(60):
        core = original if ep < 30 else changed
        if ep % lifetime == 0 or ep == 30:
            temporary = signed(change, core != 0)
        x = (
            t.randn(384, d, generator=g)
            * (t.rand(384, d, generator=g) < activity)
            / activity.sqrt()
        )
        y = x @ (core + temporary).T
        a, b, c = x.split([128, 128, 128])
        ya, yb, yc = y.split(128)
        # Refit established weights with a small update.
        w += 0.4 * ((ya - a @ w.T).T @ a / 128) * mask
        residual = ya - a @ w.T
        proposal = (residual.T @ a / 128).masked_fill(mask, 0.0)
        idx = proposal.abs().topk(slots).indices
        trial_mask = t.zeros_like(mask).scatter_(1, idx, True)
        v = proposal * trial_mask
        if policy == "adaptive":
            # Use independent feedback to retain proposals that improve predictions.
            error = yb - b @ w.T
            quality = 2 * v * (error.T @ b / 128) - v.square() * b.square().mean(0)
            trial_mask &= quality > 0.25
            v *= trial_mask
        if policy in ("fire", "fire_scaled"):
            # Count nonzero input firings while this candidate is connected.
            quality = (b != 0).float().mean(0).expand_as(w)
            if policy == "fire_scaled":
                quality = quality / 0.575
        elif policy in ("count", "frozen", "slow"):
            # Each independent nomination by residual correlation counts once.
            quality = t.ones_like(w)
        else:
            # Effect of deleting each link on squared error of a separate support batch.
            full = w + v
            quality = (
                2 * full * ((yb - b @ full.T).T @ b / 128)
                + full.square() * b.square().mean(0)
            ).clamp(0, 2)
        evidence *= 0.92 if policy == "slow" else 0.82
        if policy in ("count", "frozen", "slow"):
            # Re-nominate persistent connections by the same leave-one-out correlation.
            nominations = (
                ((yb - b @ w.T).T @ b / 128 + w * b.square().mean(0))
                .abs()
                .topk(11)
                .indices
            )
            evidence += t.zeros_like(w).scatter_(1, nominations, 1.0) * (
                mask | trial_mask
            )
        else:
            evidence += quality * (mask | trial_mask)
        old = mask.clone()
        if policy == "immediate":
            score = quality * (mask | trial_mask)
            ready = score > 0
        else:
            score = evidence
            ready = (score >= (3.6 if policy == "slow" else 1.5)) | mask
        allowed = (mask | trial_mask) & ready
        idx = score.masked_fill(~allowed, -1).topk(10).indices
        mask = t.zeros_like(mask).scatter_(1, idx, True) & allowed
        if policy == "frozen" and ep >= 29:
            mask = old

        # Freeze the decision, then evaluate on unseen samples. No test feedback.
        def acc(pred, true):
            return ((pred > 0) == (true > 0)).float().mean().item()

        w = (w + v) * mask
        rows.append(
            [
                d,
                policy,
                seed,
                ep,
                acc(c @ w.T, c @ core.T),
                acc(c @ (w + v * (~mask)).T, yc),
                float((mask * core.abs()).sum() / (8 * d)),
                float((mask * temporary.abs()).sum() / d),
                float((mask & ~old).sum() / d),
                float(mask.sum() / d),
                float(trial_mask.sum() / d),
            ]
        )
    return rows


if __name__ == "__main__":
    jobs = [
        (d, p, s)
        for d in (128, 512)
        for p in ("fire", "count", "frozen", "benefit", "immediate")
        for s in range(5)
    ]
    random.Random(1).shuffle(jobs)
    with mp.get_context("fork").Pool(6) as pool, open("plastic.csv", "w") as f:
        writer = csv.writer(f)
        writer.writerow(
            "d policy seed episode core_acc total_acc recall transient_in_bank promotions bank_size".split()
        )
        for batch in pool.imap_unordered(trial, jobs):
            writer.writerows(row[:-1] for row in batch)
            f.flush()
