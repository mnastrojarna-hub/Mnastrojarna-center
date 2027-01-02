#!/usr/bin/env python3
"""Controls a rented machine with a graphics card at Runpod through its public interface (REST API v2).

    python adn/gpu/deploy.py check                 the balance and the cards on offer with their prices
    python adn/gpu/deploy.py fleet                            every machine on the account, of any series (reads only)
    python adn/gpu/deploy.py up [hours=20] [cap=0.95] [card=...] [cloud=...]
                                                   creates the machine and starts the series G1 in it
    python adn/gpu/deploy.py status                where the series is and what the machine costs
    python adn/gpu/deploy.py pull                  copies the finished results and logs here
    python adn/gpu/deploy.py watch [minutes=100]   copies every 10 minutes; ends when a step finished or the series ended
    python adn/gpu/deploy.py export FOLDER         puts the copied results into a folder of the repository
    python adn/gpu/deploy.py extend hours=6        moves the time of the automatic stop
    python adn/gpu/deploy.py restart [commit=...]  stops the series in the machine and starts it again from another
                                                   commit; finished runs are kept and skipped, a stopped run continues
    python adn/gpu/deploy.py down yes              copies the results, then deletes the machine for good

The state (which machine, what was already copied) is kept in the folder named by G1_STATE (default ./g1_state).
The key is neither in this file nor in the repository.  In the cloud session the proxy adds it to the requests;
elsewhere it is read from the variable RUNPOD_API_KEY (or MNAI / mnai, the name the owner gave it on the environment).
Safety: the machine is created with a time of automatic stop (the provider stops it then by itself), the series
stops the machine by itself when it is done and the results were copied, and nothing here turns on automatic payments.
"""
import base64, gzip, json, os, subprocess, sys, time, urllib.error, urllib.request, uuid

API = os.environ.get("G1_API", "https://api.runpod.io/v2")      # G1_API: a stand-in for tests
SERIES = os.environ.get("G1_SERIES", "g1")          # g1: the first series; g1b: the toy worlds in depth and the two public models;
                                                    # g2: the heap of adopted parts on public models (nothing is trained)
                                                    # g4: a small model whose memory grows in use, against a larger model
NAME = "adn-" + SERIES
# what a series downloads from the repository (the first file is the script that is started) and which results are copied
PLAN = {"g1": (["adn/gpu/run.sh", "adn/gpu/g1.py"], "res_*.json g1.csv *.log"),
        "g1b": (["adn/gpu/run2.sh", "adn/gpu/twins.py", "adn/experiments/vetev/world.py", "adn/experiments/vetev/world2.py", "adn/experiments/vetev/net.py"], "*.json *.csv *.log *.out w1/*.json w2/*.json"),
        "g2": (["adn/gpu/run3.sh", "adn/gpu/g2.py", "adn/gpu/g1.py"], "g2_*.json g2*.csv *.log"),
        "g4": (["adn/gpu/run4.sh", "adn/gpu/g4.py", "adn/gpu/g2.py", "adn/gpu/g1.py"], "g4_*.json g4data.json g4*.csv *.log")}
# the third series on two machines at once: g2a runs the models up to 4 billion weights, g2b the two with 8 billion
# (run3.sh reads which part it is from the name of its results folder)
PLAN["g2a"] = PLAN["g2b"] = PLAN["g2"]
# the first series on several machines: one long run each (run.sh reads which from the name of its results folder)
PLAN["g1c3t"] = PLAN["g1c3m"] = PLAN["g1c7t"] = PLAN["g1c7m"] = PLAN["g1"]
# the second series on several machines: g1bh2, g1bh3, g1bh4 run the two public models on questions of 2, 3, 4 steps,
# g1bf the world of facts (run2.sh reads which part it is from the name of its results folder)
PLAN["g1bh2"] = PLAN["g1bh3"] = PLAN["g1bh4"] = PLAN["g1bf"] = PLAN["g1b"]
PLAN["g4a"] = PLAN["g4b"] = PLAN["g4"]          # the fourth series on two machines: one stream of questions each (run4.sh reads it the same way)
# g7: the pyramid learned in one network (a nested family of public models and a small learned head); only the heads are trained
PLAN["g7"] = (["adn/gpu/run7.sh", "adn/gpu/g7.py", "adn/gpu/g1.py"], "g7_*.json g7*.csv *.log")
# g4t: the trained form of g4 (a small model trained to read a memory of a larger model's answers, against the same traffic
# trained into its weights); on two machines g4ta takes the exact student, g4tb the three-valued one (run4t.sh reads it)
PLAN["g4t"] = (["adn/gpu/run4t.sh", "adn/gpu/g4t.py", "adn/gpu/g4.py", "adn/gpu/g2.py", "adn/gpu/g1.py"], "g4t_*.json g4tdata.json g4t*.csv *.log")
PLAN["g4ta"] = PLAN["g4tb"] = PLAN["g4t"]
# the chessboard in the world of rules (run3a.sh); on three machines one draw of the world each
PLAN["g3a"] = (["adn/gpu/run3a.sh", "adn/experiments/vetev/world2.py", "adn/experiments/vetev/net.py"], "*.json *.csv *.log *.out big/*.json small/*.json")
PLAN["g3aw0"] = PLAN["g3aw1"] = PLAN["g3aw2"] = PLAN["g3a"]
# g3b: how many table entries to sum into a weight (run3b.sh: the chessboard with 2 to 20 summed entries, the same world of rules)
PLAN["g3b"] = (["adn/gpu/run3b.sh", "adn/experiments/vetev/world2.py", "adn/experiments/vetev/net.py"], "*.json *.csv *.log *.out big/*.json")
PLAN["g3bw0"] = PLAN["g3bw1"] = PLAN["g3bw2"] = PLAN["g3b"]
# is it the facts, or the deriving? (run1c.sh: the world of rules with the right intermediate values put in, and a growing
# load of facts in the weights); on three machines one draw of the world each
PLAN["g1c"] = (["adn/gpu/run1c.sh", "adn/experiments/vetev/world2.py", "adn/experiments/vetev/net.py"], "*.json *.csv *.log *.out")
PLAN["g1cw0"] = PLAN["g1cw1"] = PLAN["g1cw2"] = PLAN["g1c"]
# G1d: the same world with a generator of its own for every part; the same number of things, a different amount to remember
PLAN["g1d"] = (["adn/gpu/run1d.sh", "adn/experiments/vetev/world2.py", "adn/experiments/vetev/net.py"], "*.json *.csv *.log *.out *.settled")
PLAN["g1dw0"] = PLAN["g1dw1"] = PLAN["g1dw2"] = PLAN["g1d"]
# G17: a weight with several values by the kind of question (the direction coefficient chosen by the query)
PLAN["g17"] = (["adn/gpu/run17.sh", "adn/experiments/vetev/world2.py", "adn/experiments/vetev/net.py"], "*.json *.csv *.log *.out *.settled")
PLAN["g17w0"] = PLAN["g17w1"] = PLAN["g17w2"] = PLAN["g17"]
# G12: how coarse may the weights be when the facts lie in the memory
PLAN["g12"] = (["adn/gpu/run12.sh", "adn/experiments/vetev/world2.py", "adn/experiments/vetev/net.py"], "*.json *.csv *.log *.out *.settled")
PLAN["g12w0"] = PLAN["g12w1"] = PLAN["g12w2"] = PLAN["g12"]
# G12, second stage: a language model trained from nothing on real text, exact or coarse weights, with a memory of text or without
# (run12b.sh; g12b does the sizes s and m, g12bs / g12bm / g12bl one size each)
PLAN["g12b"] = (["adn/gpu/run12b.sh", "adn/experiments/vetev/memtext.py", "adn/experiments/vetev/net.py", "adn/experiments/vetev/prep.py",
                 "adn/experiments/vetev/wt103_tokenizer.json"], "*.json *.csv *.log *.out *.npy trial/*.json")
PLAN["g12bs"] = PLAN["g12bm"] = PLAN["g12bl"] = PLAN["g12b"]
# g19: a memory of solved problems for a public model with coarse weights and for its exact twin (run19.sh; nothing is trained);
# g19 does the pairs with 1.7 and 4 billion weights, g19b the pair with 8 billion
PLAN["g19"] = (["adn/gpu/run19.sh", "adn/gpu/g19.py", "adn/gpu/g2.py", "adn/gpu/g1.py"], "g19_*.json g19*.csv *.log")
PLAN["g19b"] = PLAN["g19"]
# g19c: the same models and memory on all 1,319 test problems with whole replies (run19c.sh; do the coarse models lose arithmetic or only fail to finish?)
PLAN["g19c"] = (["adn/gpu/run19c.sh", "adn/gpu/g19c.py", "adn/gpu/g19.py", "adn/gpu/g2.py", "adn/gpu/g1.py"], "g19c_*.json g19c*.csv *.log")
# g21: the packed coarse models in their maker's runtime against 4-bit files of the same megabytes (run21.sh; measured megabytes, speed, quality)
PLAN["g21"] = (["adn/gpu/run21.sh", "adn/gpu/g21.py", "adn/gpu/g19.py", "adn/gpu/g2.py", "adn/gpu/g1.py", "adn/gpu/imports.py"], "g21_*.json g21*.csv *.log llama_commit.txt")
# g19t: the trained form of g19 (a coarse public model trained to read the memory of solved problems; its exact twin the same)
PLAN["g19t"] = (["adn/gpu/run19t.sh", "adn/gpu/g19t.py", "adn/gpu/g19u.py", "adn/gpu/g19.py", "adn/gpu/g2.py", "adn/gpu/g1.py"], "g19t_*.json g19t*.csv *.log")
# g20: the first heap on a real model across kinds of tasks (one coarse public model, one added part trained on a mix of
# three kinds of tasks with their memories; its exact twin the same); limits H0-H4 in docs/15, chapter 24
PLAN["g20"] = (["adn/gpu/run20.sh", "adn/gpu/g20.py", "adn/gpu/g19u.py", "adn/gpu/g19t.py", "adn/gpu/g19.py", "adn/gpu/g2.py", "adn/gpu/g1.py"], "g20_*.json g20*.csv g19t_u_teach_*.json *.log")
# g13: a pyramid whose levels were taught to say "sure / unsure" (run13.sh: the Qwen1.5 models with 0.5 to 14 billion weights,
# unmodified and tuned, answer the MMLU questions); on two machines g13a takes the model with 14 billion weights, g13b the rest
PLAN["g13"] = (["adn/gpu/run13.sh", "adn/gpu/g13.py", "adn/gpu/g1.py"], "g13_*.json *.log")
PLAN["g13a"] = PLAN["g13b"] = PLAN["g13"]
# g14: a pyramid of parts by area that grows by fill (run14.sh: the world of rules with areas; the number of parts by certainty,
# growth by the owner's rule against random growth, doubling, no growth and the final size from the start)
PLAN["g14"] = (["adn/gpu/run14.sh", "adn/experiments/vetev/world3.py", "adn/experiments/vetev/world2.py", "adn/experiments/vetev/net.py",
                "adn/experiments/vetev/pyramid_records.py"], "*.json *.csv *.log *.out")
PLAN["g14w0"] = PLAN["g14w1"] = PLAN["g14w2"] = PLAN["g14w3"] = PLAN["g14w4"] = PLAN["g14"]  # five draws (the limits R1-R4)
FILES, COPY = PLAN[SERIES]
IMAGE = "runpod/pytorch:1.0.2-cu1281-torch280-ubuntu2404"      # the image of the provider's own example: torch 2.8, CUDA 12.8
REPO = "mnastrojarna-hub/Mnastrojarna-center"
WORK, LOG = "/workspace/" + SERIES, f"/workspace/{SERIES}.out"
PREFER = ["RTX 4090", "RTX 5090", "L40S", "RTX 6000 Ada", "RTX A6000", "A40", "RTX 3090", "RTX A5000"]   # 24 GB or more
# exact names from the provider's list of cards (docs.runpod.io/references/gpu-types), for a key that may not read the catalogue
KNOWN = [("NVIDIA GeForce RTX 4090", 24), ("NVIDIA GeForce RTX 5090", 32), ("NVIDIA L40S", 48), ("NVIDIA RTX 6000 Ada Generation", 48),
         ("NVIDIA RTX A6000", 48), ("NVIDIA A40", 48), ("NVIDIA GeForce RTX 3090", 24), ("NVIDIA RTX A5000", 24)]
STATE = os.environ.get("G1_STATE", f"{SERIES}_state")
LEASE = 1.0         # hours: the automatic stop set at creation, replaced by the full time once the series runs
# asked in the machine before anything is started there: can the computation use the card?  A host with a broken driver
# shows the card to nvidia-smi and not to the computation (seen on 1. 1. 2027).  G1_CARD: a stand-in for tests
CARD = os.environ.get("G1_CARD", """python3 -c 'import torch; torch.zeros(1).cuda(); print("card usable")'""")
# the question is started detached and its answer read afterwards: one call into the machine may last 25 seconds at most,
# and the first start of the computation's library on a cold machine can take longer
ASK_CARD = f"""
mkdir -p /workspace && cat > /workspace/card_check.sh <<'EOS'
{CARD}
echo "check ended"
EOS
nohup setsid bash /workspace/card_check.sh > /workspace/card.check 2>&1 < /dev/null &
echo asked
"""
CHUNK = 700_000     # bytes per call: the interface returns at most 1 MiB of output, base64 makes it a third longer


def key():
    """The key, when a variable holds it (its value is never printed).  Without one, the session's proxy is expected to add it."""
    return next((os.environ[n].strip() for n in ("RUNPOD_API_KEY", "MNAI", "mnai") if os.environ.get(n, "").strip()), None)


def call(method, path, body=None, headers=None, ok=(200, 201, 204), tries=4):
    """One request.  Returns (status, parsed body).  Waits and repeats on 429, 502, 503, 504 and on network errors."""
    data = None if body is None else json.dumps(body).encode()
    for attempt in range(tries):
        req = urllib.request.Request(API + path, data=data, method=method)
        req.add_header("Accept", "application/json")
        if data is not None: req.add_header("Content-Type", "application/json")
        if key(): req.add_header("Authorization", "Bearer " + key())
        for k, v in (headers or {}).items(): req.add_header(k, v)
        try:
            with urllib.request.urlopen(req, timeout=60) as r: status, raw, head = r.status, r.read(), r.headers
        except urllib.error.HTTPError as e: status, raw, head = e.code, e.read(), e.headers
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            if attempt == tries - 1: raise
            time.sleep(5 * (attempt + 1)); continue
        try: parsed = json.loads(raw) if raw else None
        except ValueError: parsed = {"raw": raw[:500].decode("utf-8", "replace")}
        if status in (429, 502, 503, 504) or (status == 409 and head.get("Retry-After")):
            if attempt < tries - 1:
                time.sleep(min(60, float(head.get("Retry-After") or 5 * (attempt + 1)))); continue
        if ok is not None and status not in ok:
            raise SystemExit(f"{method} {path} answered {status}: {json.dumps(parsed)[:600]}")
        return status, parsed


def load():
    try: return json.load(open(f"{STATE}/state.json"))
    except FileNotFoundError: return {}


def save(state):
    os.makedirs(STATE, exist_ok=True)
    json.dump(state, open(f"{STATE}/state.json.tmp", "w"), indent=1); os.replace(f"{STATE}/state.json.tmp", f"{STATE}/state.json")


def machine(state):
    """The machine's id: from the state, or found by its name when the state was lost (a new session, a new folder)."""
    if not state.get("pod"):
        have = pods()
        if not have: raise SystemExit("no machine")
        state["pod"] = have[0]["id"]; save(state)
    return state["pod"]


def options(args, **defaults):
    for a in args:
        k, _, v = a.partition("=")
        if k not in defaults: raise SystemExit(f"unknown option {k}; known: {', '.join(defaults)}")
        defaults[k] = type(defaults[k])(v) if defaults[k] is not None else v
    return defaults


def stamp(hours): return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() + hours * 3600))


def balance(): return call("GET", "/billing/balance")[1]["balanceAmount"]


def pods(): return [p for p in (call("GET", "/pods")[1] or {}).get("pods", []) if p.get("name") == NAME and p.get("status") != "TERMINATED"]


def offers(min_ram=30):
    """Cards with 24 GB or more: (rank in PREFER, price or None, cloud, id, memory, availability).  With a key that may
    not read the catalogue the known cards are returned without prices; the price is then checked right after creation."""
    found = []
    for cloud in ("COMMUNITY", "SECURE"):
        status, d = call("GET", f"/catalog/gpus?include=AVAILABILITY&product=POD&cloud={cloud}&minRamPerGpu={min_ram}", ok=None)
        if status == 403:
            print("the key may not read the catalogue of cards: the known cards are tried in order, the price is checked after creation")
            return sorted((rank, None, c, gpu, memory, "unknown") for rank, (gpu, memory) in enumerate(KNOWN) for c in ("COMMUNITY", "SECURE"))
        if status != 200: raise SystemExit(f"the catalogue answered {status}: {json.dumps(d)[:300]}")
        for g in d.get("gpus", []):
            if g.get("memory", 0) < 24 or g.get("manufacturer") != "NVIDIA" or g.get("availability", "NONE") == "NONE": continue
            if not g.get(cloud.lower()): continue
            rank = next((i for i, p in enumerate(PREFER) if p in g["id"] or p in g.get("name", "")), None)
            found.append((rank if rank is not None else 99, g["price"][cloud.lower()], cloud, g["id"], g["memory"], g["availability"]))
    return sorted(found)


def show(c): return f"   {c[3]:34s} {c[4]:3d} GB  {c[2]:9s} {'price unknown' if c[1] is None else f'{c[1]:.2f} USD/h'}  availability {c[5]}"


def probe(args=()):
    """Which rights the key has, found without creating anything: requests that cannot succeed are sent and the refusals read."""
    tests = [("read the balance", "GET", "/billing/balance", None), ("list machines", "GET", "/pods", None),
             ("read the catalogue of cards", "GET", "/catalog/gpus", None),
             ("create a machine", "POST", "/pods", {"name": NAME + "-probe"}),          # no card and no image: cannot be created
             ("run a command in a machine", "POST", "/pods/no-such-machine/exec", {"command": ["true"]}),
             ("change a machine", "PATCH", "/pods/no-such-machine", {"stopAt": None}),
             ("delete a machine", "DELETE", "/pods/no-such-machine", None)]
    missing = []
    for what, method, path, body in tests:
        status, d = call(method, path, body, ok=None, tries=2)
        refused = status in (401, 403)
        if refused: missing.append(what)
        print(f"   {what:30s} {'REFUSED' if refused else 'allowed'}  (answer {status}{': ' + json.dumps(d)[:140] if refused else ''})")
    return missing


def run(pod, script, seconds=20, must=True):
    """Runs a shell script in the machine and returns its output.  Long work must be started detached."""
    _, r = call("POST", f"/pods/{pod}/exec", {"command": ["bash", "-c", script], "timeoutSeconds": seconds}, tries=6)
    if must and (r.get("timedOut") or r.get("exitCode") not in (0,)):
        raise SystemExit(f"command in the machine failed (exit {r.get('exitCode')}, timed out {r.get('timedOut')}):\n{r.get('stdout', '')[-800:]}\n{r.get('stderr', '')[-800:]}")
    return r.get("stdout", "")


# What runs in the machine.  The two script files are taken at one exact commit, so it is known what was run.
# At the end: wait until the results were copied from outside (at most 90 minutes), then stop this machine.
STARTER = r"""
set -u
mkdir -p %(work)s /workspace/code && cd /workspace/code
get() { if command -v curl > /dev/null; then curl -fsSL --retry 5 -o "$2" "$1"; else python3 -c "import sys, urllib.request; urllib.request.urlretrieve(sys.argv[1], sys.argv[2])" "$1" "$2"; fi; }
for f in %(files)s; do get https://raw.githubusercontent.com/%(repo)s/%(commit)s/$f $(basename $f) || exit 1; done
echo "code at commit %(commit)s: $(sha256sum %(names)s | cut -c1-16 | tr '\n' ' ')"
cat > /workspace/code/whole.sh <<'EOS'
#!/bin/bash
bash /workspace/code/%(script)s %(work)s; echo "%(script)s ended with $?" ; date -u +%%FT%%TZ > %(work)s/series.ended
for i in $(seq 1 540); do [ -f %(work)s/picked_up ] && break; sleep 10; done
echo "stopping this machine (results copied: $([ -f %(work)s/picked_up ] && echo yes || echo no))"
if command -v curl > /dev/null; then
  curl -s -m 60 -X POST "https://api.runpod.io/v2/pods/$RUNPOD_POD_ID/action" -H "Authorization: Bearer $RUNPOD_API_KEY" \
       -H "Content-Type: application/json" -d '{"action":"stop"}' | head -c 300
else
  python3 -c "import os, urllib.request as u; print(u.urlopen(u.Request('https://api.runpod.io/v2/pods/' + os.environ['RUNPOD_POD_ID'] + '/action', data=b'{\"action\":\"stop\"}', headers={'Authorization': 'Bearer ' + os.environ['RUNPOD_API_KEY'], 'Content-Type': 'application/json'}), timeout=60).read()[:300])"
fi
EOS
nohup setsid bash /workspace/code/whole.sh > %(log)s 2>&1 < /dev/null &
echo started
"""


def pinned(commit):
    """The machine takes the code from GitHub at exactly this commit: every file must be there."""
    commit = commit or subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
    for f in FILES:
        try: urllib.request.urlopen(f"https://raw.githubusercontent.com/{REPO}/{commit}/{f}", timeout=30)
        except urllib.error.HTTPError as e: raise SystemExit(f"{f} at commit {commit[:8]} is not on GitHub ({e.code}) - push first")
    return commit


def starter(commit):
    return STARTER % dict(work=WORK, repo=REPO, commit=commit, log=LOG, files=" ".join(FILES), names=" ".join(os.path.basename(f) for f in FILES), script=os.path.basename(FILES[0]))


# the patterns are written so that they do not match the shell that carries them
HALT = r"""
pkill -f '[w]hole\.sh'; sleep 1; pkill -f '[/]workspace/code/'; sleep 3
echo "processes of the series left: $(pgrep -fc '[/]workspace/code/')"
"""


def restart(args):
    """Stops the series in the machine and starts it again from another commit.  Nothing is deleted: a finished run
    is skipped by the series, a stopped run continues from its last saved state."""
    o = options(args, commit=None); state = load(); pod = machine(state); commit = pinned(o["commit"])
    print(run(pod, HALT, must=False).strip())
    run(pod, f"rm -f {WORK}/series.ended {WORK}/picked_up; [ -f {LOG} ] && mv {LOG} {LOG}.$(date +%s); true")
    print(run(pod, starter(commit), seconds=25).strip())
    state.update(commit=commit, restarted=stamp(0)); save(state)
    print(f"the series was started again from commit {commit[:8]}; the time of the automatic stop did not change ({state.get('stop_at')})")


def up(args):
    o = options(args, hours=20.0, cap=0.95, card=None, cloud=None, disk=15, volume=60, ram=30, cpus=4, commit=None)
    state = load()
    have = pods()
    if have: raise SystemExit(f"a machine named {NAME} already exists: {have[0]['id']} ({have[0]['status']}). Use status, or down yes.")
    commit = pinned(o["commit"])
    money = balance()
    missing = [m for m in probe() if m != "read the catalogue of cards"]
    if missing: raise SystemExit(f"the key lacks the right to: {', '.join(missing)}. Nothing was created. A key with all permissions is needed.")
    cards = [c for c in offers(o["ram"]) if (c[1] is None or c[1] <= o["cap"]) and (o["card"] is None or o["card"] in c[3]) and (o["cloud"] is None or o["cloud"] == c[2])]
    if not cards: raise SystemExit(f"no card with 24 GB or more is on offer now under {o['cap']} USD per hour")
    print(f"balance {money:.2f} USD; cards to try (best first):")
    for c in cards[:8]: print(show(c))
    pod = None
    for rank, price, cloud, gpu, memory, _ in cards:
        worst = (o["cap"] if price is None else price) * o["hours"] + (o["disk"] + o["volume"]) * 0.10 / 30 / 24 * o["hours"]
        if worst > money:
            print(f"   skip {gpu}: {o['hours']:.0f} h would cost up to {worst:.2f} USD, the balance is {money:.2f}"); continue
        # created with a short lease: if anything goes wrong before the series runs, the provider stops the machine within the hour
        body = {"name": NAME, "image": IMAGE, "cloud": cloud, "gpu": {"id": gpu, "count": 1, "minRamPerGpu": o["ram"], "minVcpuCountPerGpu": o["cpus"]},
                "disk": o["disk"], "mounts": {"persistent": {"size": o["volume"], "path": "/workspace"}}, "stopAt": stamp(LEASE)}
        # the key makes a repeat of this one request safe when its answer is lost; a second `up` is stopped by the name check above
        status, made = call("POST", "/pods", body, headers={"Idempotency-Key": str(uuid.uuid4())}, ok=None)
        if status != 201:
            print(f"   {gpu} ({cloud}) was refused: {status} {json.dumps(made)[:300]}"); continue
        state.update(pod=made["id"], card=gpu, cloud=cloud, price=made.get("cost", price), commit=commit, created=stamp(0), stop_at=body["stopAt"], fetched={}); save(state)
        print(f"created {made['id']}: {gpu} ({cloud}), {state['price']} USD/h, stops by itself at {body['stopAt']}")
        why = f"it costs {state['price']} USD/h, over the cap of {o['cap']}" if (state["price"] or 0) > o["cap"] else ready(made["id"])
        if why is None: pod = made["id"]; break
        print(f"   {made['id']} is not usable ({why}); deleting it and trying the next offer")
        call("DELETE", f"/pods/{made['id']}", ok=(200, 202, 204, 404)); state.pop("pod"); save(state)
    if not pod: raise SystemExit("no machine could be created")
    print(run(pod, "nvidia-smi --query-gpu=name,memory.total --format=csv,noheader; python3 --version; df -h /workspace | tail -1", must=False).strip())
    print(run(pod, starter(commit), seconds=25).strip())
    state["started"] = stamp(0); save(state)
    # the series runs: the lease is replaced by the full time
    status, d = call("PATCH", f"/pods/{pod}", {"stopAt": stamp(o["hours"])}, ok=None)
    if status != 200:
        print(f"THE AUTOMATIC STOP COULD NOT BE MOVED ({status}: {json.dumps(d)[:200]}). The machine would stop at {state['stop_at']}, before the series ends: deleting it.")
        call("DELETE", f"/pods/{pod}", ok=(200, 202, 204, 404)); state.pop("pod"); save(state); raise SystemExit("nothing is running")
    state["stop_at"] = stamp(o["hours"]); save(state)
    print(f"the series is running; the machine stops by itself at {state['stop_at']} at the latest")


def ready(pod, wait=1500):
    """Waits until the machine runs, takes commands and its card can be used.  Returns None when so, otherwise the reason."""
    began = time.time()
    while True:
        _, p = call("GET", f"/pods/{pod}")
        if p["status"] == "RUNNING": break
        if p["status"] in ("ERROR", "EXITED", "TERMINATED"): return f"status {p['status']}"
        if time.time() - began > wait: return f"still {p['status']} after {int(time.time() - began)} s"
        time.sleep(1 if os.environ.get("G1_FAST") else 20)
    print(f"running after {int(time.time() - began)} s")
    for attempt in range(40):       # the container may still be starting (409); a machine that never takes commands is given up after about 10 minutes
        status, r = call("POST", f"/pods/{pod}/exec", {"command": ["bash", "-c", "echo ready"], "timeoutSeconds": 10}, ok=None, tries=1)
        if status == 200 and "ready" in (r.get("stdout") or ""):
            run(pod, ASK_CARD, must=False); seen = ""
            for check in range(16):     # about two and a half minutes at most
                time.sleep(1 if os.environ.get("G1_FAST") else 3 if check == 0 else 10)
                seen = run(pod, "cat /workspace/card.check 2>/dev/null; true", must=False).strip()
                if "card usable" in seen: return None
                if "check ended" in seen: break
            return f"the computation cannot use its card: {seen.replace('check ended', '').strip()[-200:] or 'no answer'}"
        time.sleep(1 if os.environ.get("G1_FAST") else 15)
    return f"commands cannot be run in it (last answer {status}: {json.dumps(r)[:200]})"


LOOK = rf"""
cd {WORK} 2>/dev/null || {{ echo "no results folder yet"; tail -5 {LOG}; exit 0; }}
echo "== done: $(ls *.done 2>/dev/null | sed 's/.done//' | tr '\n' ' ')"
echo "== main log:"; tail -n 12 {LOG}
now=$(ls -t *.log 2>/dev/null | head -1); [ -n "$now" ] && {{ echo "== $now:"; tail -n 3 "$now" | cut -c1-300; }}
echo "== card: $(nvidia-smi --query-gpu=utilization.gpu,memory.used,memory.total --format=csv,noheader)"
echo "== disk: $(df -h /workspace | tail -1)"
[ -f series.ended ] && echo "== SERIES ENDED at $(cat series.ended)"
exit 0
"""


def status(args):
    state = load(); pod = machine(state)
    _, p = call("GET", f"/pods/{pod}", ok=(200, 404))
    if not p or p.get("status") is None: raise SystemExit(f"machine {pod} no longer exists")
    print(f"machine {pod}: {p['status']}, {p.get('cost')} USD/h, automatic stop at {p.get('stopAt')}, balance {balance():.2f} USD")
    if p["status"] == "RUNNING": print(run(pod, LOOK, must=False).strip())


def peek(args):
    """Reads only: the last lines of files in the results folder, e.g. `peek 'w2/*.out' lines=2`, with the count of processors and the load."""
    pattern = next((a for a in args if "=" not in a), "*.out"); o = options([a for a in args if "=" in a], lines=2)
    if any(ch not in "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_*?./-" for ch in pattern) or ".." in pattern or pattern.startswith("/"):
        raise SystemExit("the pattern may hold only letters, digits and _ * ? . / - and must stay inside the results folder")
    pod = machine(load())
    print(run(pod, f"""cd {WORK} || exit 0
echo "processors: $(nproc --all), load: $(cut -d' ' -f1-3 /proc/loadavg), card: $(nvidia-smi --query-gpu=utilization.gpu,memory.used --format=csv,noheader)"
for f in {pattern}; do [ -f "$f" ] && echo "== $f: $(tail -n {int(o['lines'])} "$f" | cut -c1-200 | tr '\n' '|')"; done; true""", must=False).strip())


def fetch(pod, path):
    """Copies one file from the machine (gzip, then base64 in pieces that fit the limit of one call)."""
    size = int(run(pod, f"gzip -c {path} > /tmp/out.gz && stat -c %s /tmp/out.gz").strip())
    parts = []
    for i in range((size + CHUNK - 1) // CHUNK or 1):
        parts.append(base64.b64decode(run(pod, f"dd if=/tmp/out.gz bs={CHUNK} skip={i} count=1 2>/dev/null | base64 -w0")))
    data = b"".join(parts)
    if len(data) != size: raise SystemExit(f"{path}: got {len(data)} bytes of {size}")
    return gzip.decompress(data)


def pull(args):
    state = load(); pod = machine(state)
    out = f"{STATE}/results"; os.makedirs(out, exist_ok=True)
    listing = run(pod, f"cd {WORK} && stat -c '%n %s %Y' {COPY} {LOG} 2>/dev/null; true")
    fetched, new = state.setdefault("fetched", {}), []
    for line in listing.splitlines():
        name, size, changed = line.rsplit(" ", 2)
        if fetched.get(name) == [size, changed]: continue
        open(f"{out}/{os.path.basename(name)}", "wb").write(fetch(pod, name if name.startswith("/") else f"{WORK}/{name}"))
        fetched[name] = [size, changed]; new.append(os.path.basename(name)); save(state)
    done = run(pod, f"cd {WORK} && ls *.done series.ended 2>/dev/null; true").split()
    for d in done: open(f"{out}/{d}", "w").close()
    print(f"copied {len(new)} files: {' '.join(new) or '-'}\ndone steps: {' '.join(x[:-5] for x in done if x.endswith('.done'))}")
    if "series.ended" in done:
        run(pod, f"touch {WORK}/picked_up"); print("the series has ended and everything is copied; the machine was told it may stop")
    return "series.ended" in done


def extend(args):
    o = options(args, hours=6.0); state = load()
    call("PATCH", f"/pods/{machine(state)}", {"stopAt": stamp(o["hours"])}); state["stop_at"] = stamp(o["hours"]); save(state)
    print(f"automatic stop moved to {state['stop_at']}")


def down(args):
    if args[:1] != ["yes"]: raise SystemExit("this deletes the machine and everything on it for good: say `down yes`")
    state = load(); pod = machine(state)
    _, p = call("GET", f"/pods/{pod}", ok=(200, 404))
    if p and p.get("status") == "RUNNING":
        try: pull([])
        except SystemExit as e:
            if args[1:] != ["force"]: print(f"copying failed ({e}); not deleting. Say `down yes force` to delete anyway."); raise
    call("DELETE", f"/pods/{pod}", ok=(200, 202, 204, 404))
    time.sleep(5)
    left = [x["id"] for x in pods()]
    print(f"deleted {pod}; machines named {NAME} left: {left or 'none'}; balance {balance():.2f} USD")
    state["deleted"] = stamp(0); save(state)


def watch(args):
    """Copies results every few minutes.  Ends when a step finished, when the series ended, when the machine no longer
    runs, or when the time is up - so the session that started it is woken with something to report."""
    o = options(args, minutes=100.0, every=600.0); state = load(); pod = machine(state); began = time.time()
    seen = {f for f in os.listdir(f"{STATE}/results") if f.endswith(".done")} if os.path.isdir(f"{STATE}/results") else set()
    while True:
        _, p = call("GET", f"/pods/{pod}", ok=(200, 404))
        if not p or p.get("status") != "RUNNING":
            print(f"WATCH: the machine is not running any more ({(p or {}).get('status', 'gone')})"); return
        try: ended = pull([])
        except SystemExit as e: print(f"WATCH: copying failed: {e}"); ended = False
        new = {f for f in os.listdir(f"{STATE}/results") if f.endswith(".done")} - seen
        if ended: print("WATCH: the series ended"); return
        if new: print(f"WATCH: finished steps: {' '.join(sorted(x[:-5] for x in new))}"); return
        if time.time() - began > o["minutes"] * 60: print("WATCH: time is up, nothing new finished"); return
        time.sleep(o["every"])


def export(args):
    """Puts what was copied into a folder of the repository: the table, the logs, and the per-question results gzipped."""
    if len(args) != 1: raise SystemExit("export FOLDER")
    src, total = f"{STATE}/results", 0; os.makedirs(args[0], exist_ok=True)
    for f in sorted(os.listdir(src)):
        if f.endswith(".done") or f == "series.ended": continue
        data = open(f"{src}/{f}", "rb").read()
        name = f + ".gz" if f.startswith("res_") or (f.startswith(("g2_", "g4_", "g4data", "g4t_", "g4tdata", "g7_", "g13_", "g19c_", "g21_")) and f.endswith(".json")) else f
        open(f"{args[0]}/{name}", "wb").write(gzip.compress(data, mtime=0) if name.endswith(".gz") else data); total += os.path.getsize(f"{args[0]}/{name}")
    state = load()
    json.dump({k: state.get(k) for k in ("card", "cloud", "price", "commit", "created", "started", "deleted")}, open(f"{args[0]}/machine.json", "w"), indent=1)
    print(f"exported to {args[0]}: {total / 1e6:.1f} MB")


def check(args):
    print(f"balance {balance():.2f} USD")
    print("machines:", [(p["id"], p["status"], p.get("cost")) for p in pods()] or "none")
    print("rights of the key:"); missing = probe()
    for c in offers()[:12]: print(show(c))
    if [m for m in missing if m != "read the catalogue of cards"]: raise SystemExit("the key lacks rights that the series needs")


def fleet(args):
    """Reads only: every machine on the account that is not deleted, whatever series it belongs to, and what they cost together.
    (The account may hold 8 cards at once; a machine that no series knows about would show here.)"""
    live = [p for p in (call("GET", "/pods")[1] or {}).get("pods", []) if p.get("status") != "TERMINATED"]
    for p in sorted(live, key=lambda p: str(p.get("name"))):
        print(f"{str(p.get('name')):12s} {p.get('id')}  {p.get('status')}  {p.get('cost')} USD/h")
    running = [p for p in live if p.get("status") == "RUNNING"]
    print(f"machines: {len(live)}, running: {len(running)}, together {sum(p.get('cost') or 0 for p in running):.2f} USD/h; balance {balance():.2f} USD")


if __name__ == "__main__":
    commands = dict(fleet=fleet, check=check, probe=probe, up=up, status=status, peek=peek, pull=pull, watch=watch, export=export, extend=extend, restart=restart, down=down)
    if len(sys.argv) < 2 or sys.argv[1] not in commands: raise SystemExit(__doc__)
    commands[sys.argv[1]](sys.argv[2:])
