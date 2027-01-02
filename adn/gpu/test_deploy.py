#!/usr/bin/env python3
"""Tries deploy.py against a stand-in of the provider's interface, without a key and without a real machine.

    python adn/gpu/test_deploy.py OPENAPI_JSON     (the provider's own description: https://api.runpod.io/v2/openapi.json)

What the stand-in does: every request body is checked against the provider's published schema; the commands that
deploy.py sends into "the machine" are really run, in a temporary folder that stands for /workspace, with stand-ins
for curl, nvidia-smi and the series itself (which only writes result files, one of them bigger than one call can carry).
What it cannot show: how the real service behaves where its description says nothing.
"""
import hashlib, http.server, json, os, re, shutil, subprocess, sys, tempfile, threading, time
import jsonschema, referencing, referencing.jsonschema

doc = json.load(open(sys.argv[1]))
registry = referencing.Registry().with_resource("urn:api", referencing.Resource(contents=doc, specification=referencing.jsonschema.DRAFT202012))
box = tempfile.mkdtemp(prefix="g1_standin_")
seen = dict(bodies=[], idempotency=[], inside_stop=0, deleted=0, bad=[])
pod = dict(id="standin01", name="adn-g1", status="PROVISIONING", cost=0.34, stopAt=None, asked=0)
exists = [False]
broken = [None]      # a cloud whose machines never take commands (second scenario)
narrow = [False]     # a key that may not read the catalogue of cards (third scenario)


def check(schema, body):
    errors = list(jsonschema.Draft202012Validator({"$ref": f"urn:api#/components/schemas/{schema}"}, registry=registry).iter_errors(body))
    for e in errors: seen["bad"].append(f"{schema}: {e.message[:200]}")


os.makedirs(f"{box}/bin")
stand_ins = {
    "nvidia-smi": '#!/bin/bash\necho "Stand-in RTX 4090, 24564 MiB"\n',
    # curl: the two script files get fake contents, the call to the provider from inside the machine is recorded
    "curl": f'''#!/bin/bash
out=""; url=""; while [ $# -gt 0 ]; do case "$1" in -o) out="$2"; shift;; http*) url="$1";; esac; shift; done
case "$url" in
  *raw.githubusercontent.com*run.sh|*raw.githubusercontent.com*run2.sh) printf '%s\\n' '#!/bin/bash' 'W=$1; mkdir -p $W; cd $W' 'echo "12:00 start data"; sleep 1; touch data.done; echo x > data.log' \\
     'head -c 2300000 /dev/urandom | base64 > res_big_tiers.json; echo "{{}}" > res_small.json; touch tune_big.done; echo "line" > tune_big.log' \\
     'echo "a,b" > g1.csv; echo "=== G1 RESULTS BEGIN ==="; cat g1.csv; echo "=== G1 RESULTS END ==="' > "$out";;
  *raw.githubusercontent.com*run3.sh) printf '%s\\n' '#!/bin/bash' 'W=$1; mkdir -p $W; cd $W' 'echo "12:00 start data"; sleep 1; touch data.done; echo x > data.log' \\
     'echo "{{}}" > g2_q06.json; echo "{{}}" > g2data.json; touch run_q06.done; echo "line" > run_q06.log; echo "a,b" > g2.csv; echo "a,b" > g2_differences.csv' > "$out";;
  *raw.githubusercontent.com*run3a.sh) printf '%s\\n' '#!/bin/bash' 'W=$1; mkdir -p $W/big $W/small; cd $W' 'echo "12:00 start trial"; sleep 1; echo "{{}}" > trial_c2.json' \\
     'echo "{{}}" > big/c2_d128_w1.json; echo "{{}}" > small/c2_d24_m0_w1.json; echo x > big/c2_d128_w1.npz; echo "a,b" > chess_w1.csv; echo "a,b" > small_w1.csv; touch big.done' > "$out";;
  *raw.githubusercontent.com*run1c.sh) printf '%s\\n' '#!/bin/bash' 'W=$1; mkdir -p $W; cd $W' 'echo "12:00 start trial"; sleep 1; echo "{{}}" > trial_r.json' \\
     'echo "{{}}" > r_n60000_d128_w2.json; echo x > r_n60000_d128_w2.npz; echo x > r_n60000_d128_w2.pt; echo "a,b" > given_w2.csv; echo "line" > r_n60000_d128_w2.log; touch runs.done' > "$out";;
  *raw.githubusercontent.com*run3b.sh) printf '%s\\n' '#!/bin/bash' 'W=$1; mkdir -p $W/big; cd $W' 'echo "12:00 start trial"; sleep 1; echo "{{}}" > trial_s4.json' \\
     'echo "{{}}" > big/s8_d96_w0.json; echo x > big/s8_d96_w0.npz; echo "a,b" > sum_w0.csv; touch big.done' > "$out";;
  *raw.githubusercontent.com*run14.sh) printf '%s\\n' '#!/bin/bash' 'W=$1; mkdir -p $W; cd $W' 'echo "12:00 start trial"; sleep 1; echo "{{}}" > trial_base.json' \\
     'echo "{{}}" > c_rule_w0.json; echo x > c_rule_w0.npz; echo x > c_rule_w0.pt; echo "a,b" > sum.csv; echo "line" > c_rule_w0.log; touch runs.done' > "$out";;
  *raw.githubusercontent.com*run13.sh) printf '%s\\n' '#!/bin/bash' 'W=$1; mkdir -p $W; cd $W' 'echo "12:00 start data"; sleep 1; touch data.done; echo x > data.log' \\
     'echo "{{}}" > g13_questions.json; echo "{{}}" > g13_base_14B.json; echo "{{}}" > g13_tune_14B_0.json; echo "{{}}" > g13data.json; touch tune_14B_0.done; echo "line" > tune_14B_0.log' > "$out";;
  *raw.githubusercontent.com*run4.sh) printf '%s\\n' '#!/bin/bash' 'W=$1; mkdir -p $W; cd $W' 'echo "12:00 start data"; sleep 1; touch data.done; echo x > data.log' \\
     'echo "{{}}" > g4_ans_q14.json; echo "{{}}" > g4_read_t4.json; echo "{{}}" > g4data.json; touch read_t4.done; echo "line" > read_t4.log; echo "a,b" > g4.csv' > "$out";;
  *raw.githubusercontent.com*run4t.sh) printf '%s\\n' '#!/bin/bash' 'W=$1; mkdir -p $W; cd $W' 'echo "12:00 start data"; sleep 1; touch data.done; echo x > data.log' \\
     'echo "{{}}" > g4t_ans_q14.json; echo "{{}}" > g4t_tune_q17_read_10000.json; echo "{{}}" > g4tdata.json; touch tune_q17_read_10000.done; echo "line" > tune_q17_read_10000.log; echo "a,b" > g4t.csv' > "$out";;
  *raw.githubusercontent.com*run7.sh) printf '%s\\n' '#!/bin/bash' 'W=$1; mkdir -p $W; cd $W' 'echo "12:00 start data"; sleep 1; touch data.done; echo x > data.log' \\
     'echo "{{}}" > g7_m35.json; echo "{{}}" > g7_gate_m35.json; echo "{{}}" > g7data.json; echo x > feat_m35.npz; touch gate_m35.done; echo "line" > gate_m35.log; echo "a,b" > g7.csv' > "$out";;
  *raw.githubusercontent.com*) echo "print(1)" > "$out";;
  *api.runpod.io*action*) echo "$RUNPOD_POD_ID $RUNPOD_API_KEY" >> {box}/inside_stop; echo '{{"ok":true}}';;
  *) echo "unexpected url $url" >&2; exit 1;;
esac
''',
    "sleep": '#!/bin/bash\n/bin/sleep 0.2\n',      # the wait for the pickup, shortened
}
for name, text in stand_ins.items():
    open(f"{box}/bin/{name}", "w").write(text); os.chmod(f"{box}/bin/{name}", 0o755)


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def answer(self, status, body=None):
        raw = json.dumps(body).encode() if body is not None else b""
        self.send_response(status); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(raw))); self.end_headers(); self.wfile.write(raw)

    def body(self):
        n = int(self.headers.get("Content-Length") or 0); return json.loads(self.rfile.read(n)) if n else None

    def do_GET(self):
        path = self.path.split("?")[0]
        if self.headers.get("Authorization"): seen["auth"] = self.headers.get("Authorization")
        if path == "/v2/account": return self.answer(200, {"id": "user_standin", "email": None})
        if path == "/v2/billing/balance": return self.answer(200, {"balanceAmount": 25.0, "billingMode": "PREPAID"})
        if path == "/v2/pods": return self.answer(200, {"pods": [pod] if exists[0] else []})
        if path == "/v2/catalog/gpus" and narrow[0]: return self.answer(403, {"detail": "this token does not grant catalog:read", "status": 403})
        if path == "/v2/catalog/gpus":
            if "include=AVAILABILITY" not in self.path or "product=POD" not in self.path: return self.answer(400, {"detail": "include and product"})
            gpus = [dict(id="NVIDIA GeForce RTX 4090", name="RTX 4090", pool="ADA_24", manufacturer="NVIDIA", memory=24, secure=True, community=True, price=dict(secure=0.69, community=0.34), maxCount=dict(secure=8, community=4), availability="HIGH"),
                    dict(id="NVIDIA RTX A4000", name="RTX A4000", pool=None, manufacturer="NVIDIA", memory=16, secure=True, community=True, price=dict(secure=0.25, community=0.17), maxCount=dict(secure=8, community=4), availability="HIGH"),
                    dict(id="NVIDIA GeForce RTX 3090", name="RTX 3090", pool=None, manufacturer="NVIDIA", memory=24, secure=True, community=True, price=dict(secure=0.43, community=0.22), maxCount=dict(secure=8, community=4), availability="NONE")]
            for g in gpus: check("GpuType", g)
            return self.answer(200, {"gpus": gpus})
        if path == f"/v2/pods/{pod['id']}":
            if not exists[0]: return self.answer(404, {"title": "Not Found"})
            pod["asked"] += 1
            if pod["asked"] >= 2 and pod["status"] == "PROVISIONING": pod["status"] = "RUNNING"
            return self.answer(200, pod)
        self.answer(404, {"title": "no such path in the stand-in", "path": self.path})

    def do_POST(self):
        body = self.body(); seen["bodies"].append((self.path, body))
        if self.path == "/v2/pods" and "gpu" not in body: return self.answer(422, {"detail": "supply exactly one of gpu or cpu"})     # the probe
        if self.path == "/v2/pods/no-such-machine/exec": return self.answer(404, {"title": "Not Found"})
        if self.path == "/v2/pods":
            check("CreatePodRequest", body); seen["idempotency"].append(self.headers.get("Idempotency-Key"))
            exists[0] = True; pod.update(stopAt=body.get("stopAt"), status="PROVISIONING", asked=0, cloud=body.get("cloud"))
            return self.answer(201, pod)
        if self.path == f"/v2/pods/{pod['id']}/exec":
            check("PodExecRequest", body)
            if pod["status"] != "RUNNING": return self.answer(409, {"title": "Pod is not running"})
            if broken[0] == pod.get("cloud"): return self.answer(503, {"title": "Command execution is not available for this pod right now"})
            script = body["command"][-1].replace("/workspace", f"{box}/workspace").replace("/tmp/out.gz", f"{box}/out.gz")
            env = dict(os.environ, PATH=f"{box}/bin:" + os.environ["PATH"], RUNPOD_POD_ID=pod["id"], RUNPOD_API_KEY="pod-scoped-standin")
            r = subprocess.run(body["command"][:-1] + [script], capture_output=True, env=env, timeout=body.get("timeoutSeconds", 20))
            out = r.stdout.decode("utf-8", "replace").replace(f"{box}/workspace", "/workspace")     # paths back as the machine would print them
            result = dict(stdout=out[:1 << 20], stderr=r.stderr.decode("utf-8", "replace")[:1 << 20], exitCode=r.returncode, timedOut=False, truncated=len(out) > 1 << 20, durationMs=1)
            check("PodExecResult", result)
            return self.answer(200, result)
        self.answer(404, {"title": "no such path in the stand-in"})

    def do_PATCH(self):
        if "no-such-machine" in self.path: self.body(); return self.answer(404, {"title": "Not Found"})
        body = self.body(); seen["bodies"].append((self.path, body)); seen["patched"] = body.get("stopAt"); check("UpdatePodRequest" if "UpdatePodRequest" in doc["components"]["schemas"] else "CreatePodRequest", body)
        pod["stopAt"] = body.get("stopAt"); self.answer(200, pod)

    def do_DELETE(self):
        if "no-such-machine" in self.path: return self.answer(404, {"title": "Not Found"})
        seen["deleted"] += 1; exists[0] = False; pod["status"] = "TERMINATED"; self.answer(204)


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
here = os.path.dirname(os.path.abspath(__file__))
env = dict(os.environ, G1_API=f"http://127.0.0.1:{server.server_port}/v2", G1_STATE=f"{box}/state", no_proxy="127.0.0.1", NO_PROXY="127.0.0.1", G1_CARD="echo card usable")
for name in ("RUNPOD_API_KEY", "MNAI", "mnai"): env.pop(name, None)


def deploy(*args, expect=0):
    r = subprocess.run([sys.executable, f"{here}/deploy.py", *args], capture_output=True, text=True, env=env, cwd=os.path.dirname(os.path.dirname(here)))
    print(f"--- deploy.py {' '.join(args)}  (exit {r.returncode})\n{(r.stdout + r.stderr).strip()[:1500]}")
    assert (r.returncode == 0) == (expect == 0), "unexpected exit"
    return r.stdout + r.stderr


failures = []
def must(condition, what):
    print(("ok   " if condition else "FAIL ") + what)
    if not condition: failures.append(what)


deploy("check")
out = deploy("up", "hours=20")
create = next(b for p, b in seen["bodies"] if p == "/v2/pods" and "gpu" in b)
lease = (time.mktime(time.strptime(create["stopAt"], "%Y-%m-%dT%H:%M:%SZ")) - time.mktime(time.gmtime())) / 3600
must(0.8 < lease < 1.1 and seen.get("patched") and seen["patched"] > create["stopAt"], "the machine is created with a one-hour lease; the full time is set only after the series started")
must(create["gpu"]["id"] == "NVIDIA GeForce RTX 4090" and create["cloud"] == "COMMUNITY", "the cheapest offered card with 24 GB was chosen, the 16 GB one and the sold-out one were not")
must(re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ", create["stopAt"] or "") is not None, "the machine is created with a time of automatic stop")
must(bool(seen["idempotency"][0]), "the create request carries a key that makes a repeat safe")
must("started" in out, "the series was started in the machine")
deploy("up", expect=1)
must(sum(1 for p, b in seen["bodies"] if p == "/v2/pods" and "gpu" in b) == 1, "a second `up` does not create a second machine")
time.sleep(3)
deploy("status")
out = deploy("fleet")
must("adn-g1" in out and "machines: 1, running: 1" in out and "balance" in out, "`fleet` lists every machine on the account with the cost together")
out = deploy("peek", "*.log", "lines=1")
must("processors:" in out and "== data.log:" in out, "`peek` shows the last lines of files in the results folder and changes nothing")
deploy("peek", "../x", expect=1)
out = deploy("pull")
big = f"{box}/state/results/res_big_tiers.json"
same = os.path.exists(big) and hashlib.sha256(open(big, "rb").read()).hexdigest() == hashlib.sha256(open(f"{box}/workspace/g1/res_big_tiers.json", "rb").read()).hexdigest()
must(same and os.path.getsize(big) > 3_000_000, f"a result file of {os.path.getsize(big) if os.path.exists(big) else 0} bytes arrived whole, in pieces")
must(all(os.path.exists(f"{box}/state/results/{f}") for f in ("g1.csv", "res_small.json", "data.log", "g1.out", "data.done")), "the table, the small results, the logs and the done marks arrived")
must("may stop" in out and os.path.exists(f"{box}/workspace/g1/picked_up"), "after the series ended and all was copied, the machine was told it may stop")
out = deploy("pull")
must("copied 0 files" in out or "copied 1 files: g1.out" in out, "a second pull copies nothing again (only a log that grew)")
time.sleep(4)
must(os.path.exists(f"{box}/inside_stop") and open(f"{box}/inside_stop").read().split()[:2] == ["standin01", "pod-scoped-standin"], "the machine then asked the provider to stop it, with its own id and its own key")
out = deploy("watch", "minutes=1", "every=1")
must("WATCH: the series ended" in out, "the watch ends by itself when the series ended")
deploy("export", f"{box}/exported")
must(os.path.exists(f"{box}/exported/g1.csv") and os.path.exists(f"{box}/exported/res_big_tiers.json.gz") and os.path.exists(f"{box}/exported/machine.json"), "the export holds the table, the gzipped results and the note on the machine")
os.remove(f"{box}/state/state.json")
out = deploy("status")
must("machine standin01" in out, "with the state lost, the machine is found again by its name")
env["MNAI"] = "key-from-the-variable"; deploy("check"); env.pop("MNAI")
must(seen.get("auth") == "Bearer key-from-the-variable", "a key saved in the variable MNAI is sent with the requests")
deploy("extend", "hours=3")
deploy("down", expect=1)
must(seen["deleted"] == 0, "`down` without `yes` deletes nothing")
deploy("down", "yes")
must(seen["deleted"] == 1, "`down yes` deletes the machine")
# second scenario: the cheapest machine never takes commands; it must be deleted and the next offer used
broken[0] = "COMMUNITY"; before = seen["deleted"]; env["G1_STATE"] = f"{box}/state2"; env["G1_FAST"] = "1"
deploy("up")
creates = [b for p, b in seen["bodies"] if p == "/v2/pods" and "gpu" in b][1:]
must([b["cloud"] for b in creates] == ["COMMUNITY", "SECURE"] and seen["deleted"] == before + 1 and exists[0] and pod["cloud"] == "SECURE",
     "a machine that does not take commands is deleted and the series starts on the next offer")
deploy("down", "yes", "force")
# the cheapest machine takes commands, but the computation cannot use its card (a faulty host): deleted, the next offer is used
broken[0] = None; before = seen["deleted"]; env["G1_STATE"] = f"{box}/state2b"; n = len([1 for p, b in seen["bodies"] if p == "/v2/pods" and "gpu" in b])
env["G1_CARD"] = f"[ -f {box}/card_ok ] && echo card usable || {{ touch {box}/card_ok; echo CUDA unknown error; }}"
out = deploy("up"); env["G1_CARD"] = "echo card usable"
creates = [b for p, b in seen["bodies"] if p == "/v2/pods" and "gpu" in b][n:]
must([b["cloud"] for b in creates] == ["COMMUNITY", "SECURE"] and seen["deleted"] == before + 1 and pod["cloud"] == "SECURE" and "cannot use its card: CUDA unknown error" in out
     and "the series is running" in out, "a machine whose card the computation cannot use is deleted and the series starts on the next offer")
deploy("down", "yes", "force")
# third scenario: a key that may not read the catalogue: the known cards are tried in order
broken[0] = None; narrow[0] = True; env["G1_STATE"] = f"{box}/state3"; n = len([1 for p, b in seen["bodies"] if p == "/v2/pods" and "gpu" in b])
out = deploy("up")
last = [b for p, b in seen["bodies"] if p == "/v2/pods" and "gpu" in b][n:]
must(len(last) == 1 and last[0]["gpu"]["id"] == "NVIDIA GeForce RTX 4090" and last[0]["cloud"] == "COMMUNITY" and "the series is running" in out,
     "with a key that may not read the catalogue, the series still starts on the first known card")
deploy("down", "yes", "force")
# fourth scenario: the second series (its own machine name, its own list of files, its own results)
narrow[0] = False; env["G1_STATE"] = f"{box}/state4"; env["G1_SERIES"] = "g1b"; n = len([1 for p, b in seen["bodies"] if p == "/v2/pods" and "gpu" in b])
out = deploy("up"); time.sleep(3); got = deploy("pull")
last = [b for p, b in seen["bodies"] if p == "/v2/pods" and "gpu" in b][n:]
code = set(os.listdir(f"{box}/workspace/code"))
must(len(last) == 1 and last[0]["name"] == "adn-g1b" and {"run2.sh", "twins.py", "world.py", "world2.py", "net.py"} <= code and "the series is running" in out
     and os.path.exists(f"{box}/state4/results/g1.csv") and os.path.exists(f"{box}/state4/results/res_small.json") and os.path.exists(f"{box}/state4/results/g1b.out"),
     "the second series runs under its own machine name, downloads its own files, and its results are copied")
# the series is stopped and started again from the same commit: nothing is deleted, the series runs again
os.remove(f"{box}/workspace/g1b/g1.csv"); out = deploy("restart"); time.sleep(3)
must("started" in out and "started again from commit" in out and os.path.exists(f"{box}/workspace/g1b/g1.csv") and os.path.exists(f"{box}/workspace/g1b/res_small.json"),
     "`restart` stops the series, starts it again from the given commit and keeps what was finished")
deploy("down", "yes", "force")
# fifth scenario: the third series: its own machine, its files, and its per-question results gzipped on export (the data file stays out)
env["G1_STATE"] = f"{box}/state5"; env["G1_SERIES"] = "g2"; n = len([1 for p, b in seen["bodies"] if p == "/v2/pods" and "gpu" in b])
shutil.rmtree(f"{box}/workspace/code"); out = deploy("up"); time.sleep(3); deploy("pull"); deploy("export", f"{box}/export5")
last, code, copied = [b for p, b in seen["bodies"] if p == "/v2/pods" and "gpu" in b][n:], set(os.listdir(f"{box}/workspace/code")), set(os.listdir(f"{box}/export5"))
must(len(last) == 1 and last[0]["name"] == "adn-g2" and {"run3.sh", "g2.py", "g1.py"} <= code and "the series is running" in out
     and {"g2_q06.json.gz", "g2.csv", "g2_differences.csv", "run_q06.log", "machine.json"} <= copied and not any(f.startswith("g2data") for f in copied),
     "the third series runs under its own machine name, downloads its own files, and its results are copied and exported")
deploy("down", "yes", "force")
# sixth scenario: the fourth series: its own machine and files; the answers and the data the table is computed from are exported gzipped
env["G1_STATE"] = f"{box}/state6"; env["G1_SERIES"] = "g4"; n = len([1 for p, b in seen["bodies"] if p == "/v2/pods" and "gpu" in b])
shutil.rmtree(f"{box}/workspace/code"); out = deploy("up"); time.sleep(3); deploy("pull"); deploy("export", f"{box}/export6")
last, code, copied = [b for p, b in seen["bodies"] if p == "/v2/pods" and "gpu" in b][n:], set(os.listdir(f"{box}/workspace/code")), set(os.listdir(f"{box}/export6"))
must(len(last) == 1 and last[0]["name"] == "adn-g4" and {"run4.sh", "g4.py", "g2.py", "g1.py"} <= code and "the series is running" in out
     and {"g4_ans_q14.json.gz", "g4_read_t4.json.gz", "g4data.json.gz", "g4.csv", "read_t4.log", "machine.json"} <= copied,
     "the fourth series runs under its own machine name, downloads its own files, and its results are copied and exported")
deploy("down", "yes", "force")
# seventh scenario: the series of the pyramid: its own machine and files; the per-question results are exported gzipped, the data and the stored states stay on the machine
env["G1_STATE"] = f"{box}/state7"; env["G1_SERIES"] = "g7"; n = len([1 for p, b in seen["bodies"] if p == "/v2/pods" and "gpu" in b])
shutil.rmtree(f"{box}/workspace/code"); out = deploy("up"); time.sleep(3); deploy("pull"); deploy("export", f"{box}/export7")
last, code, copied = [b for p, b in seen["bodies"] if p == "/v2/pods" and "gpu" in b][n:], set(os.listdir(f"{box}/workspace/code")), set(os.listdir(f"{box}/export7"))
must(len(last) == 1 and last[0]["name"] == "adn-g7" and {"run7.sh", "g7.py", "g1.py"} <= code and "the series is running" in out
     and {"g7_m35.json.gz", "g7_gate_m35.json.gz", "g7.csv", "gate_m35.log", "machine.json"} <= copied and not any(f.startswith(("g7data", "feat_")) for f in copied),
     "the series of the pyramid runs under its own machine name, downloads its own files, and its results are copied and exported")
deploy("down", "yes", "force")
# eighth scenario: the trained form of the fourth series, its part a: its own machine and files; answers and data exported gzipped
env["G1_STATE"] = f"{box}/state8"; env["G1_SERIES"] = "g4ta"; n = len([1 for p, b in seen["bodies"] if p == "/v2/pods" and "gpu" in b])
shutil.rmtree(f"{box}/workspace/code"); out = deploy("up"); time.sleep(3); deploy("pull"); deploy("export", f"{box}/export8")
last, code, copied = [b for p, b in seen["bodies"] if p == "/v2/pods" and "gpu" in b][n:], set(os.listdir(f"{box}/workspace/code")), set(os.listdir(f"{box}/export8"))
must(len(last) == 1 and last[0]["name"] == "adn-g4ta" and {"run4t.sh", "g4t.py", "g4.py", "g2.py", "g1.py"} <= code and "the series is running" in out
     and {"g4t_ans_q14.json.gz", "g4t_tune_q17_read_10000.json.gz", "g4tdata.json.gz", "g4t.csv", "tune_q17_read_10000.log", "machine.json"} <= copied,
     "the trained form of the fourth series runs under its own machine name, downloads its own files, and its results are copied and exported")
deploy("down", "yes", "force")
# ninth scenario: the chessboard in the world of rules, one draw of the world: its own machine and files; runs in folders exported
env["G1_STATE"] = f"{box}/state9"; env["G1_SERIES"] = "g3aw1"; n = len([1 for p, b in seen["bodies"] if p == "/v2/pods" and "gpu" in b])
shutil.rmtree(f"{box}/workspace/code"); out = deploy("up"); time.sleep(3); deploy("pull"); deploy("export", f"{box}/export9")
last, code = [b for p, b in seen["bodies"] if p == "/v2/pods" and "gpu" in b][n:], set(os.listdir(f"{box}/workspace/code"))
copied = {os.path.relpath(os.path.join(d, f), f"{box}/export9") for d, _, fs in os.walk(f"{box}/export9") for f in fs}
print("--- export of the chessboard:", sorted(copied))
must(len(last) == 1 and last[0]["name"] == "adn-g3aw1" and {"run3a.sh", "world2.py", "net.py"} <= code and "the series is running" in out
     and {"chess_w1.csv", "small_w1.csv", "trial_c2.json", "machine.json"} <= copied and any("c2_d128_w1.json" in f for f in copied)
     and any("c2_d24_m0_w1.json" in f for f in copied) and not any(f.endswith(".npz") for f in copied),
     "the series of the chessboard runs under its own machine name, downloads its own files, and its results are copied and exported")
deploy("down", "yes", "force")
# tenth scenario: the facts or the deriving, one draw of the world: its own machine and files; the networks themselves are not copied
env["G1_STATE"] = f"{box}/state10"; env["G1_SERIES"] = "g1cw2"; n = len([1 for p, b in seen["bodies"] if p == "/v2/pods" and "gpu" in b])
shutil.rmtree(f"{box}/workspace/code"); out = deploy("up"); time.sleep(3); deploy("pull"); deploy("export", f"{box}/export10")
last, code, copied = [b for p, b in seen["bodies"] if p == "/v2/pods" and "gpu" in b][n:], set(os.listdir(f"{box}/workspace/code")), set(os.listdir(f"{box}/export10"))
print("--- export of the facts-or-deriving series:", sorted(copied))
must(len(last) == 1 and last[0]["name"] == "adn-g1cw2" and {"run1c.sh", "world2.py", "net.py"} <= code and "the series is running" in out
     and {"given_w2.csv", "trial_r.json", "r_n60000_d128_w2.json", "r_n60000_d128_w2.log", "machine.json"} <= copied and not any(f.endswith((".npz", ".pt")) for f in copied),
     "the series of the facts or the deriving runs under its own machine name, downloads its own files, and its results (not its networks) are copied and exported")
deploy("down", "yes", "force")
# eleventh scenario: the pyramid with taught levels, the machine of the largest model: its own files; the full list of questions is not copied
env["G1_STATE"] = f"{box}/state11"; env["G1_SERIES"] = "g13a"; n = len([1 for p, b in seen["bodies"] if p == "/v2/pods" and "gpu" in b])
shutil.rmtree(f"{box}/workspace/code"); out = deploy("up"); time.sleep(3); deploy("pull"); deploy("export", f"{box}/export11")
last, code, copied = [b for p, b in seen["bodies"] if p == "/v2/pods" and "gpu" in b][n:], set(os.listdir(f"{box}/workspace/code")), set(os.listdir(f"{box}/export11"))
print("--- export of the taught pyramid:", sorted(copied))
must(len(last) == 1 and last[0]["name"] == "adn-g13a" and {"run13.sh", "g13.py", "g1.py"} <= code and "the series is running" in out
     and {"g13_questions.json.gz", "g13_base_14B.json.gz", "g13_tune_14B_0.json.gz", "tune_14B_0.log", "machine.json"} <= copied and not any(f.startswith("g13data") for f in copied),
     "the series of the taught pyramid runs under its own machine name, downloads its own files, and its results (not the full list of questions) are copied and exported")
deploy("down", "yes", "force")
# twelfth scenario: how many table entries to sum into a weight, one draw of the world on its own machine
env["G1_STATE"] = f"{box}/state12"; env["G1_SERIES"] = "g3bw0"; n = len([1 for p, b in seen["bodies"] if p == "/v2/pods" and "gpu" in b])
shutil.rmtree(f"{box}/workspace/code"); out = deploy("up"); time.sleep(3); deploy("pull"); deploy("export", f"{box}/export12")
last, code, copied = [b for p, b in seen["bodies"] if p == "/v2/pods" and "gpu" in b][n:], set(os.listdir(f"{box}/workspace/code")), set(os.listdir(f"{box}/export12"))
print("--- export of the summed entries:", sorted(copied))
must(len(last) == 1 and last[0]["name"] == "adn-g3bw0" and {"run3b.sh", "world2.py", "net.py"} <= code and "the series is running" in out
     and {"sum_w0.csv", "trial_s4.json", "machine.json"} <= copied and any("s8_d96_w0.json" in f for f in copied) and not any(f.endswith(".npz") for f in copied),
     "the series of the summed entries runs under its own machine name, downloads its own files, and its tables and results (not the networks) are copied and exported")
deploy("down", "yes", "force")
# thirteenth scenario: the pyramid of parts that grows by fill, one draw of the world on its own machine
env["G1_STATE"] = f"{box}/state13"; env["G1_SERIES"] = "g14w0"; n = len([1 for p, b in seen["bodies"] if p == "/v2/pods" and "gpu" in b])
shutil.rmtree(f"{box}/workspace/code"); out = deploy("up"); time.sleep(3); deploy("pull"); deploy("export", f"{box}/export13")
last, code, copied = [b for p, b in seen["bodies"] if p == "/v2/pods" and "gpu" in b][n:], set(os.listdir(f"{box}/workspace/code")), set(os.listdir(f"{box}/export13"))
print("--- export of the growing pyramid:", sorted(copied))
must(len(last) == 1 and last[0]["name"] == "adn-g14w0" and {"run14.sh", "world3.py", "world2.py", "net.py", "pyramid_records.py"} <= code and "the series is running" in out
     and {"sum.csv", "trial_base.json", "c_rule_w0.json", "c_rule_w0.log", "machine.json"} <= copied and not any(f.endswith((".npz", ".pt")) for f in copied),
     "the series of the growing pyramid runs under its own machine name, downloads its own files, and its tables and results (not the networks) are copied and exported")
deploy("down", "yes", "force"); env.pop("G1_SERIES")
# the wrappers: the part of a series can be the first argument (a permission rule for the script covers that form); a stand-in python3 shows the series
os.makedirs(f"{box}/stub"); open(f"{box}/stub/python3", "w").write('#!/bin/bash\necho "series=$G1_SERIES args=${*:2}"\n'); os.chmod(f"{box}/stub/python3", 0o755)
def wrapper(name, *args, **more):
    r = subprocess.run(["bash", f"{here}/{name}.sh", *args], capture_output=True, text=True, env=dict(env, PATH=f"{box}/stub:{os.environ['PATH']}", **more))
    return r.returncode, (r.stdout + r.stderr).strip()
got = [wrapper("g4", "part=b", "up", "card=A40"), wrapper("g1b", "part=h3", "status"), wrapper("g2", "part=b", "fleet"), wrapper("g1", "part=c7t", "pull"),
       wrapper("g4", "status"), wrapper("g4", "pull", G4_PART="a"), wrapper("g2", "part=zz", "up"), wrapper("g7", "up", "hours=3"),
       wrapper("g4t", "part=b", "up", "card=A40"), wrapper("g4t", "status"), wrapper("g4t", "part=c", "up"),
       wrapper("g3a", "part=w2", "up", "card=A40"), wrapper("g3a", "pull"), wrapper("g3a", "part=w3", "up"),
       wrapper("g1c", "part=w0", "up", "card=A40"), wrapper("g1c", "status"), wrapper("g1c", "part=c7t", "up"),
       wrapper("g13", "part=a", "up", "card=A40"), wrapper("g13", "status"), wrapper("g13", "part=c", "up"),
       wrapper("g3b", "part=w0", "up", "hours=7"), wrapper("g3b", "status"), wrapper("g3b", "part=w3", "up"),
       wrapper("g14", "part=w0", "up", "hours=7"), wrapper("g14", "status"), wrapper("g14", "part=w7", "up"), wrapper("g14", "part=w4", "status"),
       *[wrapper(n, *a) for n in ("g1d", "g17", "g12") for a in (("part=w0", "up", "hours=7"), ("status",), ("part=w3", "up"))],
       wrapper("g19", "up", "hours=3"), wrapper("g19", "part=b", "status"), wrapper("g19", "part=c", "up"),
       wrapper("g19t", "up", "hours=2"), wrapper("g19t", "status"), wrapper("g20", "up", "hours=3"), wrapper("g20", "status")]
print("--- wrappers:", got)
must(got[:6] == [(0, "series=g4b args=up card=A40"), (0, "series=g1bh3 args=status"), (0, "series=g2b args=fleet"), (0, "series=g1c7t args=pull"),
                 (0, "series=g4 args=status"), (0, "series=g4a args=pull")] and got[6][0] == 1 and "series=" not in got[6][1] and got[7] == (0, "series=g7 args=up hours=3")
     and got[8:10] == [(0, "series=g4tb args=up card=A40"), (0, "series=g4t args=status")] and got[10][0] == 1 and "series=" not in got[10][1]
     and got[11:13] == [(0, "series=g3aw2 args=up card=A40"), (0, "series=g3a args=pull")] and got[13][0] == 1 and "series=" not in got[13][1]
     and got[14:16] == [(0, "series=g1cw0 args=up card=A40"), (0, "series=g1c args=status")] and got[16][0] == 1 and "series=" not in got[16][1]
     and got[17:19] == [(0, "series=g13a args=up card=A40"), (0, "series=g13 args=status")] and got[19][0] == 1 and "series=" not in got[19][1]
     and got[20:22] == [(0, "series=g3bw0 args=up hours=7"), (0, "series=g3b args=status")] and got[22][0] == 1 and "series=" not in got[22][1]
     and got[23:25] == [(0, "series=g14w0 args=up hours=7"), (0, "series=g14 args=status")] and got[25][0] == 1 and "series=" not in got[25][1]
     and got[26] == (0, "series=g14w4 args=status")  # the growing pyramid has five draws (its limits ask for four of five)
     and all(got[27 + 3 * i: 29 + 3 * i] == [(0, f"series={n}w0 args=up hours=7"), (0, f"series={n} args=status")] and got[29 + 3 * i][0] == 1 and "series=" not in got[29 + 3 * i][1]
             for i, n in enumerate(("g1d", "g17", "g12")))
     and got[36:38] == [(0, "series=g19 args=up hours=3"), (0, "series=g19b args=status")] and got[38][0] == 1 and "series=" not in got[38][1]
     and got[39:41] == [(0, "series=g19t args=up hours=2"), (0, "series=g19t args=status")]
     and got[41:43] == [(0, "series=g20 args=up hours=3"), (0, "series=g20 args=status")],
     "each wrapper addresses the part given as its first argument or by its variable, and refuses an unknown part")
must(not seen["bad"], f"every request body fits the provider's published schema {seen['bad'][:3]}")
must(subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), "plan_check.py")], capture_output=True).returncode == 0,
     "every file that a run script calls, and every module its programs import, is in the deploy plan of its series (plan_check.py)")
print("\nALL PASSED" if not failures else f"\n{len(failures)} FAILED: {failures}")
sys.exit(1 if failures else 0)
