from pathlib import Path
import sys, csv, random, multiprocessing as mp

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent / "r06"))
import core as c

if __name__ == "__main__":
    c.init()
    jobs = [
        (448, m, 16, 2, s)
        for s in range(401, 407)
        for m in ["fixed", "grow", "low", "adaptive", "random"]
    ]
    random.Random(890).shuffle(jobs)
    with mp.get_context("fork").Pool(int(sys.argv[1])) as pool, open(
        ROOT / "scale.csv", "w"
    ) as f:
        writer = csv.writer(f)
        writer.writerow(c.HEADER)
        for rows in pool.imap_unordered(c.job, jobs):
            writer.writerows(rows)
            f.flush()
            print(*rows[0][:5], rows[0][11], flush=True)
