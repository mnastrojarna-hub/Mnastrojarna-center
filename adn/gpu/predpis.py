"""Reads the training prescription (adn/docs/17-predpis-uceni.md) so that a training program can prove it follows it.

  python3 adn/gpu/predpis.py            lists every instruction with its state
  predpis.check(["U1", "U2", ...])      in a training program: stops when an instruction that must be followed is missing

An instruction is a table row "| U7 | what to do | where it comes from | state |".  The state begins with one of:
  platí       in force (verified elsewhere and adopted, or a dead end we closed)
  předběžně   our own measurement, in force until the opponent's review says otherwise; the program has a switch, on
  otevřené    not decided; the program has a switch, the named series sets it
A training program must follow every instruction in the first two states and must know every open one.
"""

import os, re, sys

PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "docs", "17-predpis-uceni.md")
STATES = ("platí", "předběžně", "otevřené")


def rules(path=PATH):
    """[(id, what to do, state)] in the order of the document; stops on a row whose state is not one of STATES"""
    out = []
    for line in open(path, encoding="utf-8"):
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cells) == 4 and re.fullmatch(r"U\d+", cells[0]):
            state = next((s for s in STATES if cells[3].startswith(s)), None)
            if state is None:
                raise SystemExit(f"{cells[0]}: the state must begin with one of {STATES}, found: {cells[3]!r}")
            out.append((cells[0], cells[1], state))
    ids = [r[0] for r in out]
    if len(set(ids)) != len(ids) or not ids:
        raise SystemExit("the prescription has no instructions, or two with the same number")
    return out


def check(followed, known_open=()):
    """followed: instructions the program carries out; known_open: open ones it has a switch for"""
    all_rules = rules()
    missing = [i for i, _, state in all_rules if state != "otevřené" and i not in followed]
    unknown = [i for i, _, state in all_rules if state == "otevřené" and i not in followed and i not in known_open]
    if missing or unknown:
        raise SystemExit(f"the training program does not follow the prescription: missing {missing}, open and not handled {unknown}")
    return all_rules


if __name__ == "__main__":
    for number, text, state in rules():
        print(f"{number:>4}  {state:<10} {text[:150]}")
    print(len(rules()), "instructions:", ", ".join(f"{sum(r[2] == s for r in rules())} {s}" for s in STATES))
