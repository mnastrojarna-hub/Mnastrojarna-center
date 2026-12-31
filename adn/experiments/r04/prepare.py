"""Convert public datasets to train/test tensors. No fitting on test."""

import csv, gzip, io, zipfile
import numpy as np
import torch as t
from pathlib import Path
from sklearn.feature_extraction.text import TfidfVectorizer

root = Path(__file__).parent
data = root / "data"
sets = []


def add(x, y, z, u, scale=False):
    x, z = t.tensor(x, dtype=t.float32), t.tensor(z, dtype=t.float32)
    if scale:
        mu = x.mean(0)
        sd = x.std(0).clamp_min(0.01)
        x, z = (x - mu) / sd, (z - mu) / sd
    sets.append((x, t.tensor(y, dtype=t.long), z, t.tensor(u, dtype=t.long)))


with np.load(data / "mnist.npz") as f:
    add(
        f["x_train"].reshape(-1, 784) / 255.0,
        f["y_train"],
        f["x_test"].reshape(-1, 784) / 255.0,
        f["y_test"],
    )


def fashion(part):
    def read(kind, n):
        return np.frombuffer(
            gzip.decompress((data / (part + "-" + kind + ".gz")).read_bytes()),
            dtype=np.uint8,
            offset=n,
        )

    return read("images-idx3-ubyte", 16).reshape(-1, 784) / 255.0, read(
        "labels-idx1-ubyte", 8
    )


add(*fashion("train"), *fashion("t10k"))
with zipfile.ZipFile(data / "letter.zip") as f:
    rows = f.read("letter-recognition.data").decode().splitlines()
    y = [ord(a[0]) - 65 for a in rows]
    x = np.array([a[2:].split(",") for a in rows], dtype=np.float32)
    add(x[:16000], y[:16000], x[16000:], y[16000:], True)
with zipfile.ZipFile(data / "har.zip") as outer, zipfile.ZipFile(
    io.BytesIO(outer.read("UCI HAR Dataset.zip"))
) as f:

    def har(part):
        def read(k):
            return np.loadtxt(
                f.open("UCI HAR Dataset/" + part + "/" + k + "_" + part + ".txt")
            )

        return read("X"), read("y") - 1

    add(*har("train"), *har("test"), True)


def news(part):
    with open(data / (part + ".csv"), encoding="utf-8") as f:
        y, a, b = zip(*csv.reader(f))
    return [s + " " + r for s, r in zip(a, b)], t.tensor(list(map(int, y))) - 1


x, y = news("train")
z, u = news("test")
vector = TfidfVectorizer(max_features=8192, sublinear_tf=True, dtype=np.float32)


def pack(matrix):
    a = np.zeros((matrix.shape[0], 48), np.int64)
    for i in range(len(a)):
        p = slice(matrix.indptr[i], matrix.indptr[i + 1])
        ix = matrix.indices[p][matrix.data[p].argsort()[::-1][:48]]
        a[i, : len(ix)] = ix + 1
    return t.from_numpy(a)


sets.append((pack(vector.fit_transform(x)), y, pack(vector.transform(z)), u))
for row in sets:
    print([tuple(a.shape) for a in row])
t.save(sets, data / "sets.pt")
