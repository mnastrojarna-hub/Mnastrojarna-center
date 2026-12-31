import json, re
from pathlib import Path

p = Path("data")
for role in ["train", "test"]:

    def save(name, lines):
        (p / (role + name)).write_text("\n".join(lines))

    save(
        "cz",
        [
            l[9:]
            for l in (p / ("cz" + ("test" if role == "test" else "") + ".conllu"))
            .read_text()
            .splitlines()
            if l.startswith("# text = ")
        ],
    )
    s = (p / "drama.txt").read_text().splitlines()
    i = int(0.9 * len(s))
    save("en", s[:i] if role == "train" else s[i:])
    articles = json.load(open(p / ("squad.json" if role == "train" else "dev.json")))[
        "data"
    ]
    for flag, name in enumerate(["other", "history"]):
        save(
            name,
            [
                b["context"]
                for a in articles
                if bool(
                    re.search(
                        "war|empire|history|revolution|dynasty|conquest|renaissance",
                        a["title"].lower(),
                    )
                )
                == flag
                for b in a["paragraphs"]
            ],
        )
