"""Series G21 on a graphics card: the public models with three values of a weight in their PACKED form, measured
(megabytes on the disk and on the card, speed, quality), against the common 4-bit files of exact models of the SAME
SIZE OF FILE.  (adn/README.md, chapter 6, direction S4; limits E0-E6 in docs/15-adn-r-vyzkumna-vetev.md, chapter 28.)

So far the megabytes of the coarse models were computed from their number of weights: they ran unpacked, in 16 bits.
Here every model runs as its packed file in the runtime its maker publishes for it (llama.cpp, the maker's fork; the
commit that was built is written into every result).  Nothing is trained.

Adopted (docs/16-plan-stavby.md): the models (B3), 4-bit weights (B1), the runtime (C3).  New and measured here: the
packed coarse model against the 4-bit file of a smaller exact model at the same megabytes, on our sets (knowledge
without the memory, knowledge read from the memory, two given paragraphs, school arithmetic with whole replies).

  g2.py  data WORK                       the knowledge sets of series G2 (the same questions)
  g19.py data WORK limit=1319            the arithmetic problems (the first 500 are those of G2, G19)
  g21.py run    WORK NAME REPO FILE SERVER [key=value ...]
        keys: bits (bits a weight, for the table)   limit   slots (replies written side by side, 16)
              layers (layers on the card: 99 = all, 0 = the processor)   most (cap of an arithmetic reply, 1024)
  g21.py table  WORK CSV
  g21.py limits FOLDER [FOLDER_OF_G19C]
"""

import gzip, json, os, re, subprocess, sys, threading, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import g2
from g1 import right, settings

OLD = int(os.environ.get("G19C_OLD", 500))  # so many first arithmetic problems were asked in G2 and G19; the limits read the rest
KNOW = ("nq_closed", "nq_dense", "hotpot_given")
SAME = (("t4", "q17k"), ("t8", "q4k"), ("t27", "q8k"))  # packed coarse model, 4-bit file of a smaller exact model: about the same megabytes
ORDER = ("q06k", "t17", "q17k", "t4", "q4k", "t8", "q8k", "t27")


def card():
    """megabytes of the card's memory in use now (0 when there is no card)"""
    try:
        return int(subprocess.run(["nvidia-smi", "--query-gpu=memory.used", "--format=csv,noheader,nounits"], capture_output=True, text=True, timeout=20).stdout.split()[0])
    except Exception:
        return 0


class Server:
    """the runtime serving one packed file; `peak` is the most card memory seen while it ran"""

    def __init__(self, binary, file, context, slots, layers, port, log):
        self.port, self.peak, self.alive = port, card(), True
        self.run = subprocess.Popen([binary, "-m", file, "-c", str(context), "-np", str(slots), "-ngl", str(layers), "--port", str(port), "--host", "127.0.0.1",
                                     "--jinja", "--no-webui"], stdout=open(log, "a"), stderr=subprocess.STDOUT)
        threading.Thread(target=self.watch, daemon=True).start()
        began = time.time()
        while True:
            if self.run.poll() is not None:
                raise SystemExit(f"the runtime stopped while loading {file}: see {log}")
            try:
                if json.load(urllib.request.urlopen(f"http://127.0.0.1:{port}/health", timeout=5)).get("status") == "ok":
                    break
            except Exception:
                pass
            if time.time() - began > 900:
                self.stop()
                raise SystemExit(f"the runtime did not load {file} in 15 minutes: see {log}")
            time.sleep(1)

    def watch(self):
        while self.alive:
            self.peak = max(self.peak, card())
            time.sleep(0.5)

    def host(self):
        """the most memory of the computer (not the card) the runtime held, megabytes"""
        try:
            return round(int(re.search(r"VmHWM:\s+(\d+)", open(f"/proc/{self.run.pid}/status").read()).group(1)) / 1e3)
        except Exception:
            return 0

    def ask(self, system, user, most):
        body = dict(messages=[dict(role="system", content=system), dict(role="user", content=user)], temperature=0, top_k=1, top_p=1, min_p=0, max_tokens=most,
                    cache_prompt=False, chat_template_kwargs=dict(enable_thinking=False))
        req = urllib.request.Request(f"http://127.0.0.1:{self.port}/v1/chat/completions", json.dumps(body).encode(), {"Content-Type": "application/json"})
        for attempt in range(3):
            try:
                t0 = time.time()
                r = json.load(urllib.request.urlopen(req, timeout=1800))
                text = re.sub(r"<think>.*?</think>", "", r["choices"][0]["message"].get("content") or "", flags=re.S).strip()
                return dict(text=text, pieces=r["usage"]["completion_tokens"], read=r["usage"]["prompt_tokens"], cut=r["choices"][0].get("finish_reason") == "length",
                            seconds=time.time() - t0)
            except Exception as e:
                error = repr(e)[:200]
                time.sleep(2)
        return dict(text="", pieces=0, read=0, cut=False, seconds=0.0, failed=error)

    def stop(self):
        host, self.alive = self.host(), False
        self.run.terminate()
        try:
            self.run.wait(60)
        except Exception:
            self.run.kill()
        time.sleep(3)
        return host


def prompts(work, limit):
    """name of the set -> [(the question's record, system prompt, user prompt, cap of the reply)]; the prompts of G2 and G19"""
    d, out = json.load(open(f"{work}/g2data.json")), {}
    for cond, (questions, paragraphs) in g2.sets(d, limit).items():
        if cond in KNOW:
            many = limit or (500 if cond.startswith("hotpot") else 1000)  # the first questions of the sets of series G2
            questions, paragraphs = questions[:many], paragraphs[:many] if paragraphs is not None else None
            out[cond] = [(q, g2.ASK if paragraphs is None else g2.ASK_MEMORY, ("" if paragraphs is None else g2.memory(ps)) + f"Question: {q['question']}?", g2.SHORT)
                         for q, ps in zip(questions, paragraphs or [None] * len(questions))]
    sums = json.load(open(f"{work}/g19data.json"))["problems"]
    out["gsm"] = [(p, g2.SOLVE, p["question"], None) for p in (sums[:limit] if limit else sums)]
    return out


def run(work, name, repo, file, binary, args):
    c = settings(args, dict(bits=0.0, limit=0, slots=16, layers=99, most=1024, port=8090))
    from huggingface_hub import hf_hub_download

    path = file if os.path.exists(file) else hf_hub_download(repo, file, local_dir=f"{work}/models")
    megabytes, sets, log, before = round(os.path.getsize(path) / 1e6, 1), prompts(work, c["limit"]), f"{work}/server_{name}.log", card()
    # 1. one reply at a time, a short context: the memory the model itself takes on the card, and the speed one user sees
    server = Server(binary, path, 4096, 1, c["layers"], c["port"], log)
    loaded = server.peak - before
    first = [server.ask(s, u, 256) for _, s, u, _ in sets["gsm"][:8]]
    single = round(sum(r["pieces"] for r in first) / max(sum(r["seconds"] for r in first), 1e-9), 1)
    loaded, host = max(loaded, server.peak - before), server.stop()
    print(time.strftime("%H:%M:%S"), name, "file", megabytes, "MB | on the card", loaded, "MB | in the computer", host, "MB | pieces a second, one reply at a time", single, flush=True)
    # 2. every set, `slots` replies side by side
    server, got, speed, t_all, n_all = Server(binary, path, 3072 * c["slots"], c["slots"], c["layers"], c["port"], log), {}, {}, 0.0, 0
    for cond, items in sets.items():
        t0 = time.time()
        with ThreadPoolExecutor(c["slots"]) as pool:
            replies = list(pool.map(lambda it: server.ask(it[1], it[2], it[3] or c["most"]), items))
        rows = []
        for (q, _, _, _), r in zip(items, replies):
            if cond == "gsm":
                number = g2.last_number(r["text"])
                rows.append(dict(id=q["id"], reply=number[:40], ok=bool(g2.same_number(number, q["answers"][0])), ended="Answer:" in r["text"], pieces=r["pieces"], read=r["read"],
                                 cut=r["cut"], failed="failed" in r, text=r["text"]))
            else:
                line = r["text"].split("\n")[0]
                rows.append(dict(id=q["id"], reply=line[:120], ok=bool(right(line, q["answers"])), f1=round(g2.overlap(line, q["answers"]), 3), pieces=r["pieces"], read=r["read"],
                                 cut=r["cut"], failed="failed" in r, refused="not enough information" in line.lower()))
        seconds, pieces = time.time() - t0, sum(r["pieces"] for r in replies)
        got[cond], speed[cond], t_all, n_all = rows, round(pieces / max(seconds, 1e-9), 1), t_all + seconds, n_all + pieces
        print(time.strftime("%H:%M:%S"), name, cond, len(rows), "right", round(100 * float(np.mean([x["ok"] for x in rows])), 1), "| failed requests", sum(x["failed"] for x in rows),
              "| cut", sum(x["cut"] for x in rows), "| pieces a second", speed[cond], "| e.g.", json.dumps([(q["question"][:50], x["reply"][:30], q["answers"][0][:30]) for (q, _, _, _), x in list(zip(items, rows))[:2]]), flush=True)
    busy, host2 = server.peak - before, server.stop()
    commit = open(f"{work}/llama_commit.txt").read().strip() if os.path.exists(f"{work}/llama_commit.txt") else ""
    json.dump(dict(name=name, repo=repo, file=os.path.basename(path), megabytes=megabytes, megabytes_are="the size of the packed file on the disk", bits=c["bits"],
                   card_megabytes_model=loaded, card_megabytes_busy=busy, computer_megabytes=max(host, host2), slots=c["slots"], speed_single=single,
                   speed_many=round(n_all / max(t_all, 1e-9), 1), speed=speed, layers_on_card=c["layers"], runtime_commit=commit, sets=got), open(f"{work}/g21_{name}.json", "w"))


def finished(folder, start="g21_"):
    runs = {}
    for f in sorted(os.listdir(folder)):
        if f.startswith(start) and f.endswith((".json", ".json.gz")):
            r = json.load(gzip.open(f"{folder}/{f}", "rt") if f.endswith(".gz") else open(f"{folder}/{f}"))
            if "sets" in r:
                runs[r["name"]] = r
    return runs


def marks(r):
    """set -> per question: right answers (knowledge: the strict score of shared words), arithmetic only on the fresh problems"""
    out = {cond: np.array([x["f1"] for x in r["sets"][cond]], float) for cond in KNOW if cond in r["sets"]}
    out.update({cond + "_in": np.array([x["ok"] for x in r["sets"][cond]], float) for cond in KNOW if cond in r["sets"]})
    out["gsm"] = np.array([x["ok"] for x in r["sets"]["gsm"][OLD:]], float)
    return out


def table(work, csv):
    import pandas as pd

    runs, rng, rows = finished(work), np.random.default_rng(0), []
    for name in [n for n in ORDER if n in runs] + sorted(set(runs) - set(ORDER)):
        r, m = runs[name], marks(runs[name])
        row = dict(run=name, file_megabytes=r["megabytes"], card_megabytes_model=r["card_megabytes_model"], card_megabytes_busy=r["card_megabytes_busy"],
                   pieces_a_second_one=r["speed_single"], pieces_a_second_many=r["speed_many"])
        for cond, x in m.items():
            if len(x):
                row[cond], row[cond + "_low"], row[cond + "_high"] = g2.interval(x, rng)
        gsm = r["sets"]["gsm"][OLD:]
        row["gsm_n"], row["gsm_without_answer_line"], row["gsm_cut"] = len(gsm), sum(not x["ended"] for x in gsm), sum(x["cut"] for x in gsm)
        rows.append(row)
    frame = pd.DataFrame(rows)
    frame.to_csv(csv, index=False)
    print(frame[[c for c in frame.columns if not c.endswith(("_low", "_high"))]].to_string(index=False))


def limits(folder, g19c=None):
    """The limits written down before the first run (docs/15-adn-r-vyzkumna-vetev.md, chapter 28), one line each."""
    runs, rng = finished(folder), np.random.default_rng(0)
    m = {name: marks(r) for name, r in runs.items()}

    def say(limit, verdict, text):
        print(f"{limit:3s} {verdict:16s} {text}", flush=True)

    def minus(a, b, cond):
        x, y = m[a][cond], m[b][cond]
        mean, low, high = g2.interval(x - y, rng)
        return mean, f"{mean} points [{low}, {high}] (better in {int(((x - y) > 0).sum())}, worse in {int(((x - y) < 0).sum())} of {len(x)})"

    # E0: the packed file in the maker's runtime answers like the unpacked model did in series G19c (whole replies, the same fresh problems)
    old = finished(g19c, "g19c_") if g19c and os.path.isdir(g19c) else {}
    for name in ("t4", "t17"):
        if name in runs and name in old and len(m[name]["gsm"]):
            was, now = round(100 * float(np.mean([x["ok"] for x in old[name]["sets"]["plain"][OLD:]])), 1), round(100 * float(m[name]["gsm"].mean()), 1)
            say("E0", "met" if abs(now - was) <= 2 else "NOT met", f"{name} packed: {now} % of the fresh arithmetic problems; unpacked in series G19c: {was} % (limit: within 2 points)")
        else:
            say("E0", "not run", f"{name} here and in series G19c")
    for name in ("t17", "t4", "t8", "t27"):  # E1: the model really runs packed
        if name in runs:
            r = runs[name]
            say("E1", "met" if r["card_megabytes_model"] <= 1.5 * r["megabytes"] else "NOT met",
                f"{name}: file {r['megabytes']:.0f} MB, on the card with one short reply {r['card_megabytes_model']} MB, with {r['slots']} replies side by side "
                f"{r['card_megabytes_busy']} MB (limit: the model on the card at most 1.5 times its file)")
        else:
            say("E1", "not run", name)
    for limit, (coarse, exact) in zip(("E2", "E3", "E6"), (SAME[1], SAME[0], SAME[2])):  # the same megabytes: packed coarse against 4-bit smaller exact
        if coarse not in runs or exact not in runs or not len(m[coarse]["gsm"]):
            say(limit, "not run", f"{coarse} and {exact}")
            say("E4", "not run", f"{coarse} and {exact}")
            continue
        (sums, sums_text), (read, read_text), (closed, closed_text) = minus(coarse, exact, "gsm"), minus(coarse, exact, "nq_dense"), minus(coarse, exact, "nq_closed")
        hot, hot_text = minus(coarse, exact, "hotpot_given")
        say(limit, "met" if sums >= 2 and read >= -1 else "NOT met",
            f"{coarse} ({runs[coarse]['megabytes']:.0f} MB) minus {exact} ({runs[exact]['megabytes']:.0f} MB): arithmetic {sums_text} (limit: at least 2); "
            f"knowledge read from the memory, strict {read_text} (limit: at least -1); two given paragraphs {hot_text}")
        say("E5", "met" if closed >= 2 else "NOT met", f"{coarse} minus {exact}, knowledge without the memory, strict: {closed_text} (limit: at least 2)")
        ratio = runs[coarse]["speed_single"] / max(runs[exact]["speed_single"], 1e-9)
        say("E4", "met" if ratio >= 0.7 else "NOT met", f"{coarse} writes {runs[coarse]['speed_single']} pieces a second, {exact} {runs[exact]['speed_single']} (one reply at a time): "
                                                         f"{ratio:.2f} times (limit: at least 0.7); side by side {runs[coarse]['speed_many']} and {runs[exact]['speed_many']}")


TWINS = (("t17", "q17k"), ("t4", "q4k"), ("t8", "q8k"))  # the same model: three values of a weight against its usual 4-bit file
PRICE = 0.59  # dollars an hour for the rented card of this series


def e0_met(runs, m, g19c):
    """name -> did the packed model meet E0 (within 2 points of its unpacked run in series G19c)?  Only models that were compared."""
    old = finished(g19c, "g19c_") if g19c and os.path.isdir(g19c) else {}
    return {name: abs(100 * float(m[name]["gsm"].mean()) - 100 * float(np.mean([x["ok"] for x in old[name]["sets"]["plain"][OLD:]]))) <= 2
            for name in ("t4", "t17") if name in runs and name in old and len(m[name]["gsm"])}


def addendum(folder, g19c=None):
    """Lines added after the opponent's review, part 6 (chapter 28, addendum of 2 Jan 2027 11:09 UTC, written before the
    first result).  The limits E0-E6 above stay as written; these lines are an addendum and say so."""
    runs, rng = finished(folder), np.random.default_rng(0)
    m = {name: marks(r) for name, r in runs.items()}

    def say(limit, verdict, text):
        print(f"{limit:4s} {verdict:22s} {text}", flush=True)

    def exact(x, least=None, most=None):  # unrounded mean and interval; 'confirmed' when the far end of the interval keeps the limit too
        means = x[rng.integers(0, len(x), (4000, len(x)))].mean(1)
        mean, low, high = 100 * x.mean(), 100 * np.quantile(means, 0.025), 100 * np.quantile(means, 0.975)
        point = (least is None or mean >= least) and (most is None or mean <= most)
        sure = (least is None or low >= least) and (most is None or high <= most)
        return mean, low, ("confirmed" if sure else "met in the point only" if point else "NOT met"), f"{mean:+.2f} points [{low:+.2f}, {high:+.2f}]"

    valid, within, fails, e0 = {}, {}, {}, e0_met(runs, m, g19c)
    for name in [n for n in ORDER if n in runs]:  # E1 again: the card reports MiB, the file is in MB; a reading of nothing is no reading
        r = runs[name]
        on_card, busy = r["card_megabytes_model"] * 1.048576, r["card_megabytes_busy"] * 1.048576
        size = max(r["megabytes"], 1e-9)
        valid[name] = on_card > 0 and on_card >= 0.8 * r["megabytes"]
        say("E1+", "INVALID reading" if not valid[name] else "met" if on_card <= 1.5 * r["megabytes"] else "NOT met",
            f"{name}: file {r['megabytes']:.0f} MB | on the card with one short reply {on_card:.0f} MB = {on_card / size:.2f} times the file | with {r['slots']} replies side by side "
            f"{busy:.0f} MB = {busy / size:.2f} times | in the computer {r['computer_megabytes']} MB | layers asked on the card {r['layers_on_card']} "
            f"(addendum: valid only from 0.8 times the file; limit 1.5 times)")
        failed = sum(x.get("failed", False) for rows in r["sets"].values() for x in rows)
        within[name], fails[name] = valid[name] and on_card <= 1.5 * r["megabytes"], failed
        cut = sum(x.get("cut", False) for x in r["sets"]["gsm"])
        say("V", "reported", f"{name}: failed requests {failed} | arithmetic replies that used up the cap {cut} of {len(r['sets']['gsm'])} | "
                             f"answer line present {sum(x['ended'] for x in r['sets']['gsm'])}")
    for limit, (coarse, four) in zip(("E2", "E3", "E6"), (SAME[1], SAME[0], SAME[2])):
        if coarse not in runs or four not in runs or not len(m[coarse]["gsm"]):
            say("E7", "not run", f"{coarse} and {four}")
            continue
        sums, _, v_sums, t_sums = exact(m[coarse]["gsm"] - m[four]["gsm"], 2.0)
        read, _, v_read, t_read = exact(m[coarse]["nq_dense"] - m[four]["nq_dense"], -1.0)
        hot, _, v_hot, t_hot = exact(m[coarse]["hotpot_given"] - m[four]["hotpot_given"], -2.0)
        speed = runs[coarse]["speed_single"] / max(runs[four]["speed_single"], 1e-9)
        say(limit + "+", "two stages", f"{coarse} minus {four}: arithmetic {t_sums} -> {v_sums} | knowledge read from the memory {t_read} -> {v_read}")
        say("E7", v_hot, f"{coarse} minus {four}, two given paragraphs, strict: {t_hot} (addendum; limit: at least -2)")
        # the whole verdict of a pair (opponent, part 7): also the upper limit of E1, E0 where the model has it, and no failed request
        checks = {"main limit": sums >= 2 and read >= -1, "E7": hot >= -2, f"E4 (speed {speed:.2f} times)": speed >= 0.7,
                  "E1 (a valid reading, at most 1.5 times the file)": within.get(coarse, False),
                  "E0": e0.get(coarse, coarse not in ("t4", "t17")), "no failed request": fails.get(coarse, 1) == 0 and fails.get(four, 1) == 0}
        passed = all(checks.values())
        say("PAIR", "passed" if passed else "did NOT pass", f"{coarse} against {four}: " + ("all of " + ", ".join(checks) if passed else "not met: " + ", ".join(k for k, v in checks.items() if not v))
                                                            + (" - exploratory pair: another family of models, a file 19 % larger" if limit == "E6" else ""))
    for coarse, four in TWINS:  # E8: what three values of a weight cost on the SAME model
        if coarse in runs and four in runs and len(m[coarse]["gsm"]):
            parts = [f"{cond} {exact(m[coarse][cond] - m[four][cond])[3]}" for cond in ("gsm",) + KNOW]
            say("E8", "reported", f"{coarse} ({runs[coarse]['megabytes']:.0f} MB) minus the same model in 4 bits {four} ({runs[four]['megabytes']:.0f} MB, "
                                  f"{runs[four]['megabytes'] / max(runs[coarse]['megabytes'], 1e-9):.2f} times larger): " + " | ".join(parts) + " (addendum, no limit)")
    for name in [n for n in ORDER if n in runs]:  # what a right answer costs with the replies side by side
        r, parts = runs[name], []
        for cond in ("gsm",) + KNOW:
            rows = r["sets"][cond]
            seconds = sum(x["pieces"] for x in rows) / max(r["speed"][cond], 1e-9)
            score = sum(x["ok"] for x in rows) if cond == "gsm" else sum(x["f1"] for x in rows)
            parts.append(f"{cond} {3600 * score / max(seconds, 1e-9):.0f} right an hour, {1000 * PRICE * seconds / 3600 / max(score, 1e-9):.3f} dollars a thousand right")
        say("COST", "reported", f"{name}, {r['slots']} replies side by side, card at {PRICE} dollars an hour: " + " | ".join(parts) + " (addendum, no limit)")


if __name__ == "__main__":
    dict(run=lambda a: run(a[0], a[1], a[2], a[3], a[4], a[5:]), table=lambda a: table(a[0], a[1]), limits=lambda a: (limits(a[0], *a[1:2]), addendum(a[0], *a[1:2])))[sys.argv[1]](sys.argv[2:])
