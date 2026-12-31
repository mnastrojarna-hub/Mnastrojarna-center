"""Revisit R02 in a deep model. A fixed live budget includes temporary links."""

import lifelong as l
from lifelong import *


class Plastic(l.Net):
    def __init__(self, mode, d, D):
        super().__init__("grow", d, D)
        self.ratio = int(mode[-2:]) / 100
        self.method = mode[:-2]
        for w in self.matrices():
            w.trial = t.zeros_like(w.mask)
            w.merit = t.zeros_like(w)

    @t.no_grad()
    def before(self, step, total):
        for w in self.matrices():
            if step <= total * 0.75:
                w.ema.mul_(0.9).add_(w.grad, alpha=0.1)
                # First-order effect of deleting the edge: -w*gradient.
                signal = -w * w.grad
                if self.method == "count":
                    signal = (signal > 0).float()
                else:
                    signal = signal.clamp_min(0.0)
                w.merit.mul_(0.97).add_(signal, alpha=0.03)
            w.grad.mul_(w.mask)

    @t.no_grad()
    def rewire(self, opt, step, total, gen):
        if step % 80 or step > total * 0.75:
            return
        for w in self.matrices():
            live = w.shape[1] // 4
            slots = round(live * self.ratio / (1 + self.ratio))
            # Retain high-scoring trials and long-term edges. The remainder expire.
            score = w.merit if self.method == "count" else w.merit.sqrt() * w.abs()
            drop = score.masked_fill(~w.mask, t.inf).topk(slots, largest=False).indices
            add = w.ema.abs().masked_fill(w.mask, -t.inf).topk(slots).indices
            w.mask.scatter_(1, drop, False).scatter_(1, add, True)
            w.trial.zero_().scatter_(1, add, True)
            for x in (w, w.merit, opt.state[w]["exp_avg"], opt.state[w]["exp_avg_sq"]):
                x.scatter_(1, drop, 0.0).scatter_(1, add, 0.0)
            w.ema.zero_()


if __name__ == "__main__":
    l.Net = Plastic
    jobs = [
        (m, d, 8, s, "balanced")
        for m in ["count30", "benefit10", "benefit30", "benefit50"]
        for d in (256, 384)
        for s in (101, 102, 103)
    ]
    l.execute(jobs, "plastic", int(sys.argv[1]))
