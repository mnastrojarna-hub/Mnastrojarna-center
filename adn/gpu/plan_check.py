"""Before a paid run: does the deploy plan of every series copy every file that its run script needs?

    python plan_check.py            (all series)      python plan_check.py g21 g19c   (only these)

deploy.py copies only the files named in PLAN[series] to the machine, all into one folder.  This check reads PLAN
and, for each series: (1) every file of the plan exists in the repository; (2) every file the run script calls as
"$HERE/NAME" or as the program of a `step` line is in the plan; (3) every module of the repository that a copied
Python program imports (also inside functions) is in the plan.  No network, a second.  Ends with an error when
something is missing.  Why: the third start of series G21 stopped because imports.py was not in the plan.
"""
import ast
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))


def plans():
    tree, space = ast.parse(open(os.path.join(HERE, "deploy.py"), encoding="utf-8").read()), {}
    for node in tree.body:  # only the statements that fill PLAN
        if isinstance(node, ast.Assign) and any("PLAN" in ast.unparse(t) for t in node.targets):
            exec(compile(ast.Module([node], []), "deploy.py", "exec"), space)
    return space["PLAN"]


def faults(files):
    out, names = [], {os.path.basename(f) for f in files}
    for f in files:
        if not os.path.exists(os.path.join(ROOT, f)):
            out.append(f"{f} is not in the repository")
    script = open(os.path.join(ROOT, files[0]), encoding="utf-8").read()
    called = set(re.findall(r'\$HERE/([\w.-]+\.\w+)', script)) | set(re.findall(r'^\s*step\s+\S+\s+([\w.-]+\.py)\b', script, re.M))
    called |= set(re.findall(r'\bstep\s+[\w$-]+\s+([\w.-]+\.py)\b', script))
    out += [f"{os.path.basename(files[0])} calls {c}, which the plan does not copy" for c in sorted(called - names)]
    for f in files:
        if not f.endswith(".py") or not os.path.exists(os.path.join(ROOT, f)):
            continue
        folder = os.path.dirname(os.path.join(ROOT, f))
        for node in ast.walk(ast.parse(open(os.path.join(ROOT, f), encoding="utf-8").read())):
            mods = [a.name for a in node.names] if isinstance(node, ast.Import) else [node.module] if isinstance(node, ast.ImportFrom) and node.module and not node.level else []
            for m in mods:
                top = m.split(".")[0] + ".py"
                if os.path.exists(os.path.join(folder, top)) and top not in names:
                    out.append(f"{os.path.basename(f)} line {node.lineno} imports {top}, which the plan does not copy")
    return sorted(set(out))


if __name__ == "__main__":
    plan, bad = plans(), 0
    for series in sys.argv[1:] or sorted(plan):
        found = faults(plan[series][0])
        bad += len(found)
        for line in found:
            print(f"{series}: {line}")
    print("plan check:", "all files are in the plans" if not bad else f"{bad} FAULTS")
    sys.exit(1 if bad else 0)
