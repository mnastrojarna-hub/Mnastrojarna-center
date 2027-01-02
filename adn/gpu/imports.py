"""Before a paid run: can every module that the given programs import be loaded on this machine?

    python imports.py PROGRAM.py [PROGRAM.py ...]

Reads the programs and the modules of this folder that they import (also imports written inside functions), collects
every module that belongs neither to Python nor to this folder, and imports each one.  Prints what is missing and ends
with an error then, so a run script can stop in seconds, before anything that costs time or money.
Why: series G21 lost two machines to a package that only the data step needed (scipy, then scikit-learn).
"""
import ast
import importlib
import os
import sys


def needed(programs):
    here = os.path.dirname(os.path.abspath(__file__))
    local = {f[:-3] for f in os.listdir(here) if f.endswith(".py")}
    seen, todo, found = set(), [p[:-3] if p.endswith(".py") else p for p in programs], {}
    while todo:
        module = todo.pop()
        if module in seen:
            continue
        seen.add(module)
        for node in ast.walk(ast.parse(open(os.path.join(here, module + ".py"), encoding="utf-8").read())):
            if isinstance(node, ast.Import):
                names = [a.name for a in node.names]
            elif isinstance(node, ast.ImportFrom) and node.module and not node.level:
                names = [node.module]
            else:
                continue
            for name in names:
                top = name.split(".")[0]
                if top in local:
                    todo.append(top)
                elif top not in sys.stdlib_module_names:
                    found.setdefault(name, f"{module}.py line {node.lineno}")
    return found


if __name__ == "__main__":
    missing = []
    for name, where in sorted(needed(sys.argv[1:]).items()):
        try:
            importlib.import_module(name)
        except Exception as error:  # a broken package counts as missing too
            missing.append(f"{name} ({where}): {type(error).__name__}: {str(error)[:120]}")
    if missing:
        print("MISSING MODULES:\n  " + "\n  ".join(missing))
        sys.exit(1)
    print(f"imports: all {len(needed(sys.argv[1:]))} outside modules load")
