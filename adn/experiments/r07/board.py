"""Predict before observing. Episodic RAM and fast associations on a drifting table."""

import numpy as np, csv
from pathlib import Path

N, K, S = 128, 8, 24


def run(drift, noise):
    rng = np.random.default_rng(907)
    shape = (S, N)
    target = rng.integers(K, size=shape)
    last = np.full(shape, -1)
    stamp = np.full(shape, -1000)
    count = np.zeros(shape, int)
    scores = np.zeros((*shape, K))
    hist = scores.copy()
    agreed = {q: last.copy() for q in (1, 2, 3)}
    features = {
        d: rng.choice([-1.0, 1.0], size=(N, d)) / np.sqrt(d) for d in (32, 128, 512)
    }
    W = {d: np.zeros((S, d, K)) for d in features}
    results = {}
    utility = np.zeros((S, 4))

    for step in range(96):
        rate = drift if drift >= 0 else (0 if step < 48 or step >= 80 else 0.08)
        change = rng.random(shape) < rate
        target = (target + change * rng.integers(1, K, size=shape)) % K

        def add(name, pred):
            value = np.where(pred < 0, 1 / K, pred == target)
            if step >= 32:
                results.setdefault(name, []).append(value.mean(1))

        age = step - stamp
        for ttl in (1, 2, 3):
            add("board" + str(ttl), np.where(age <= ttl, last, -1))
        add("latest", last)

        def pick(a):
            return np.where(a.sum(2) > 0, a.argmax(2), -1)

        add("votes", pick(hist))
        add("decay", pick(scores))
        for q, a in agreed.items():
            add("sleep" + str(q), a)
            add("dual" + str(q), np.where(age <= 3, last, a))
        pool = np.stack([last, pick(hist), pick(scores), agreed[2]], axis=1)
        add("auto", pool[np.arange(S), utility.argmax(1)])
        for d, X in features.items():
            logits = X @ W[d]
            pred = logits.argmax(2)
            add("fast" + str(d), pred)
            add("fast_board" + str(d), np.where(age <= 3, last, pred))
        # Same observation schedule and independent corruption for all policies.
        b = np.arange(S)[:, None]
        key = rng.random(shape).argsort(1)[:, :24]
        obs = (
            target[b, key]
            + (rng.random(key.shape) < noise) * rng.integers(1, K, size=key.shape)
        ) % K
        # Learn from only the newly supplied, possibly wrong observations.
        utility = 0.80 * utility + (
            np.take_along_axis(pool, key[:, None, :], axis=2) == obs[:, None, :]
        ).mean(-1)
        count[b, key] = np.where(obs == last[b, key], count[b, key] + 1, 1)
        stamp[b, key] = step
        last[b, key] = obs
        hist[b, key, obs] += 1
        scores *= 0.85
        scores[b, key, obs] += 1
        for d, X in features.items():
            A = X[key]
            W[d] *= 0.97
            W[d] += 0.65 * A.transpose(0, 2, 1) @ (np.eye(K)[obs] - A @ W[d])
        if (step + 1) % 4 == 0:
            for q, a in agreed.items():
                a[count >= q] = last[count >= q]
    for name, tracks in results.items():
        for seed, acc in enumerate(np.mean(tracks, 0)):
            yield [drift, noise, seed, name, acc]


if __name__ == "__main__":
    with open(Path(__file__).with_suffix(".csv"), "w") as f:
        writer = csv.writer(f)
        writer.writerow("drift noise stream policy accuracy".split())
        for drift in (0.0, 0.01, 0.08, -1.0):
            for noise in (0.0, 0.2):
                writer.writerows(run(drift, noise))
