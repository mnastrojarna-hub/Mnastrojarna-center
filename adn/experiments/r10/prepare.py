from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "r09"))
import lm
from lm import t


def split(folder, seed):
    tr, v, test = lm.data(folder)
    idx = t.randperm(len(tr), generator=t.Generator().manual_seed(seed + 600))[:2048]
    return tr[idx], v, test


if __name__ == "__main__":
    for seed in range(901, 904):
        for name, x in zip(["tr", "val", "te"], split(sys.argv[1], seed)):
            Path(name + str(seed) + ".bin").write_bytes(
                bytes(x.byte().flatten().tolist())
            )
