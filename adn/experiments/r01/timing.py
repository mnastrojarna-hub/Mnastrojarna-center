"""One core, forward pass including memory construction, synthetic inputs resident."""
from stable import Stable, e
import torch as t
import csv, statistics, time

t.manual_seed(19)
s, v, q, y = e.data(t.Generator().manual_seed(852))
def lookup():
    p = t.zeros_like(s).scatter(1, s, v)
    u = p.gather(1, q)
    return p.gather(1, u)
assert t.equal(lookup(), y[1])
with t.inference_mode(), open("timing.csv", "w") as f:
    w = csv.writer(f)
    w.writerow(["kind","d","board","pct","ms_per_batch","queries_per_s"])
    for kind,b,p in [("lookup",64,0),("untied",64,0),("shared",64,0),("adn",64,0),("adn",32,30),("adn",32,50)]:
        m = Stable(kind,48,8 if kind=="adn" else 0,2 if kind=="adn" else 0,b,p).eval()
        fn = lookup if kind=="lookup" else lambda: m(s,v,q)
        for _ in range(10):
            fn()
        times=[]
        for _ in range(9):
            start=time.perf_counter()
            for _ in range(30):
                fn()
            times.append((time.perf_counter()-start)/30)
        med=statistics.median(times)
        w.writerow([kind,48 if kind!="lookup" else 0,b,p,med*1000,96/med])
