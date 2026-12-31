from sleep import *

# One region, varying workload. All changes happen between evaluations.
with open("local" + str(seed) + ".csv", "w") as f:
    w = csv.writer(f)
    w.writerow(
        "seed policy night active pre_active post_active post_full extra_cells freed created".split()
    )
    full = banks[0]
    for policy in ["keep", "prune", "flat"]:
        state = None
        idle = np.zeros(65536, "i")
        old = np.zeros(65536, bool)
        for night, n in enumerate([8192, 32768, 65536, 8192, 8192, 65536], 1):
            a = full[:n]
            before = test(state, a) if state is not None else 0
            # Sleep: rebuild from the currently available labelled examples.
            first, _ = routes(a)
            idle += 1
            idle[first] = 0
            preserve = old if policy == "keep" else old & (idle < 2)
            fresh = consolidate(a, policy, preserve)
            now = fresh[1] >= 0
            # No observations: retain inactive parents and any surviving subtrees.
            if state is not None:
                silent = idle > 0
                fresh[0][silent] = state[0][silent]
                idx = np.where(silent & now & old)[0]
                for j in range(4):
                    fresh[2][fresh[1][idx] + j] = state[2][state[1][idx] + j]
            state = fresh
            w.writerow(
                [
                    seed,
                    policy,
                    night,
                    n,
                    before,
                    test(state, a),
                    test(state, full),
                    len(state[2]),
                    4 * (old & ~now).sum(),
                    4 * (now & ~old).sum(),
                ]
            )
            old = now
