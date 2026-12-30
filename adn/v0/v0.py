#!/usr/bin/env python3
"""V0 — všech pět dílů pohromadě na umělém světě.

STAV: ARCHIV — NESPOUŠTĚT. Nikdy netrénováno, žádný výsledek. Úlohu vyřeší jednoduchá pravidla
bez sítě (docs/07). Vlastní model je odložen, dokud není zrcadlo (docs/08).

Úloha: ohodnotit hypotézu "když z entity e0 půjdu vztahy r1..rk, skončím v t" (k = 1..3).
Fakta nejsou ve vahách: každý příklad má vlastní náhodný svět a model ho vidí jen přes
vyhledávání v databázi. Databázi plní pět zdrojů s různou chybovostí; jeden z nich opisuje.

Díly:
  1. smyčka        — tentýž blok se pouští `pruchodu`-krát (sdílené váhy)
  2. zastavení     — hlava odhaduje, jestli je průběžný verdikt už správně (dál / zapsat)
  3. číslo běhu    — vstup dostává vektor pořadí průchodu
  4. databáze      — mezi vrstvami bloku se čte z vnější tabulky faktů jednoho zdroje
  5. nástěnka      — každá varianta (jeden zdroj) zapíše svůj stav; finální čtenář je přečte všechny

Spuštění:  python v0.py --varianta plna --seed 0
"""
import argparse
import json
import math
import pathlib
import time

import torch
import torch.nn as nn
import torch.nn.functional as F

N_ENT, N_REL, N_SRC, MAX_HOP = 48, 4, 5, 3
CHYBOVOST = (0.10, 0.20, 0.30, None, 0.40)  # podíl chybných faktů ve zdroji; None = opisuje
KOPIE = {3: 2}                              # zdroj 3 opisuje zdroj 2
STAV, PAMET = 0, 6                          # pozice tokenů: STAV, E0, R1, R2, R3, T, PAMET

VARIANTY = {
    # název: (průchodů, číslo běhu, databáze, čtení, přenos stavu, různé zdroje)
    "plna":         (4, True,  True,  "nastenka", False, True),
    "prumer":       (4, True,  True,  "prumer",   False, True),
    "posledni":     (4, True,  True,  "posledni", False, True),
    "prenos":       (4, True,  True,  "posledni", True,  True),
    "stejny_zdroj": (4, True,  True,  "nastenka", False, False),
    "bez_cisla":    (4, False, True,  "nastenka", False, True),
    "1_pruchod":    (1, True,  True,  "nastenka", False, True),
    "bez_db":       (4, True,  False, "nastenka", False, True),
}


# ----------------------------------------------------------------------------- svět
def retez(tabulka, e0, rel, k):
    """Projde řetěz vztahů v tabulce faktů (B, R, E) a vrátí cílovou entitu."""
    radky = torch.arange(e0.shape[0])
    e = e0.clone()
    for h in range(MAX_HOP):
        e = torch.where(h < k, tabulka[radky, rel[:, h], e], e)
    return e


def svet(B, gen, podil_pravdivych=0.5):
    pravda = torch.randint(N_ENT, (B, N_REL, N_ENT), generator=gen)
    zpravy = torch.empty(B, N_SRC, N_REL, N_ENT, dtype=torch.long)
    for s, p in enumerate(CHYBOVOST):
        if p is None:
            continue
        chyba = torch.rand(B, N_REL, N_ENT, generator=gen) < p
        posun = torch.randint(1, N_ENT, (B, N_REL, N_ENT), generator=gen)
        zpravy[:, s] = torch.where(chyba, (pravda + posun) % N_ENT, pravda)
    for s, z in KOPIE.items():
        zpravy[:, s] = zpravy[:, z]
    e0 = torch.randint(N_ENT, (B,), generator=gen)
    k = torch.randint(1, MAX_HOP + 1, (B,), generator=gen)
    rel = torch.randint(N_REL, (B, MAX_HOP), generator=gen)
    y = torch.rand(B, generator=gen) < podil_pravdivych
    posun = torch.randint(1, N_ENT, (B,), generator=gen)
    cil = retez(pravda, e0, rel, k)
    t = torch.where(y, cil, (cil + posun) % N_ENT)
    rel_vstup = torch.where(torch.arange(MAX_HOP)[None] < k[:, None], rel, torch.full_like(rel, N_REL))
    return dict(pravda=pravda, zpravy=zpravy, e0=e0, rel=rel, rel_vstup=rel_vstup, t=t, y=y.float(), k=k)


def poradi_zdroju(B, gen, ruzne):
    if ruzne:
        return torch.rand(B, N_SRC, generator=gen).argsort(dim=1)
    return torch.randint(N_SRC, (B, 1), generator=gen).expand(B, N_SRC).contiguous()


def pravidla(d):
    """Ručně napsaná pravidla jako měřítko: co jde z téže databáze dostat bez učení."""
    y = d["y"].bool()
    po_zdrojich = torch.stack([retez(d["zpravy"][:, s], d["e0"], d["rel"], d["k"]) == d["t"]
                               for s in range(N_SRC)], dim=1)
    hlasy = torch.mode(d["zpravy"], dim=1).values
    return {
        "jeden nahodny zdroj": (po_zdrojich == y[:, None]).float().mean().item(),
        "nejlepsi zdroj": (po_zdrojich[:, 0] == y).float().mean().item(),
        "aspon jeden zdroj potvrdi": (po_zdrojich.any(dim=1) == y).float().mean().item(),
        "hlasovani po faktech": ((retez(hlasy, d["e0"], d["rel"], d["k"]) == d["t"]) == y).float().mean().item(),
    }


# ----------------------------------------------------------------------------- model
class Blok(nn.Module):
    def __init__(self, d, hlav=4):
        super().__init__()
        self.n1, self.n2 = nn.LayerNorm(d), nn.LayerNorm(d)
        self.att = nn.MultiheadAttention(d, hlav, batch_first=True)
        self.ff = nn.Sequential(nn.Linear(d, 4 * d), nn.GELU(), nn.Linear(4 * d, d))

    def forward(self, x):
        a = self.n1(x)
        x = x + self.att(a, a, a, need_weights=False)[0]
        return x + self.ff(self.n2(x))


class V0(nn.Module):
    def __init__(self, d=64, pruchodu=4, cislo_behu=True, db=True, cteni="nastenka", prenos=False):
        super().__init__()
        self.pruchodu, self.cislo_behu, self.db, self.cteni, self.prenos = pruchodu, cislo_behu, db, cteni, prenos
        self.ent = nn.Embedding(N_ENT, d)
        self.rel = nn.Embedding(N_REL + 1, d)
        self.src = nn.Embedding(N_SRC, d)
        self.role = nn.Parameter(torch.randn(7, d) * 0.02)
        self.krok = nn.Embedding(pruchodu, d)
        self.b1, self.b2 = Blok(d), Blok(d)                 # jeden blok smyčky = b1 → čtení z databáze → b2
        self.dotaz, self.klic, self.zapis = nn.Linear(d, d), nn.Linear(d, d), nn.Linear(d, d)
        self.skala = nn.Parameter(torch.tensor(10.0))
        self.norma = nn.LayerNorm(d)
        self.verdikt, self.stop = nn.Linear(d, 1), nn.Linear(d, 1)
        self.ctenar, self.cti, self.final = Blok(d), nn.Parameter(torch.randn(d) * 0.02), nn.Linear(d, 1)
        maska = torch.zeros(2, 7, 1)
        maska[0, STAV], maska[1, PAMET] = 1.0, 1.0
        self.register_buffer("maska", maska)

    def forward(self, d, poradi, prah_stop=None):
        B, K = poradi.shape
        radky = torch.arange(B)
        nula = torch.zeros(B, self.ent.embedding_dim)
        vstup = torch.stack([nula, self.ent(d["e0"]), *self.rel(d["rel_vstup"]).unbind(1), self.ent(d["t"]), nula], 1)
        vstup = vstup + self.role
        # klíče všech dvojic (vztah, entita); obsah (hodnoty) přichází zvenku
        klice = F.normalize(self.klic(self.rel.weight[:N_REL, None] + self.ent.weight[None]), dim=-1).reshape(-1, vstup.shape[-1])

        verdikty, stopy, zaznamy, pouzito = [], [], [], []
        x = None
        for j in range(K):
            zdroj = poradi[:, j]
            if x is None or not self.prenos:
                x = vstup
            x = x + self.maska[0] * self.src(zdroj)[:, None]
            hodnoty = self.ent(d["zpravy"][radky, zdroj].reshape(B, -1)) if self.db else None
            stavy, v_j, s_j = [], [], []
            for p in range(self.pruchodu):
                if self.cislo_behu:
                    x = x + self.maska[0] * self.krok.weight[p]
                x = self.b1(x)
                if self.db:
                    vahy = F.softmax(F.normalize(self.dotaz(x[:, STAV]), dim=-1) @ klice.T * self.skala, dim=-1)
                    nalez = torch.einsum("bn,bnd->bd", vahy, hodnoty)
                    x = x + self.maska[1] * self.zapis(nalez)[:, None]
                x = self.b2(x)
                s = self.norma(x[:, STAV])
                stavy.append(s)
                v_j.append(self.verdikt(s).squeeze(-1))
                s_j.append(self.stop(s).squeeze(-1))
            v_j, s_j, stavy = torch.stack(v_j, 1), torch.stack(s_j, 1), torch.stack(stavy, 1)
            verdikty.append(v_j)
            stopy.append(s_j)
            if prah_stop is None:
                kde = torch.full((B,), self.pruchodu - 1)
            else:  # zapsat při prvním průchodu, kdy si hlava věří; jinak po posledním
                jisty = torch.sigmoid(s_j) > prah_stop
                kde = torch.where(jisty.any(1), jisty.float().argmax(1), torch.full((B,), self.pruchodu - 1))
            pouzito.append(kde + 1)
            zaznamy.append((stavy[radky, kde] + self.src(zdroj), v_j[radky, kde]))

        verdikty, stopy = torch.stack(verdikty, 1), torch.stack(stopy, 1)      # (B, K, průchodů)
        if self.cteni == "nastenka":
            nastenka = torch.stack([z for z, _ in zaznamy], 1)                  # (B, K, d)
            cteno = self.ctenar(torch.cat([self.cti.expand(B, 1, -1), nastenka], 1))[:, 0]
            final = self.final(self.norma(cteno)).squeeze(-1)
        elif self.cteni == "prumer":
            final = torch.stack([v for _, v in zaznamy], 1).mean(1)
        else:
            final = zaznamy[-1][1]
        return final, verdikty, stopy, torch.stack(pouzito, 1)


# ----------------------------------------------------------------------------- trénink a měření
def ztrata(final, verdikty, stopy, y):
    yy = y[:, None, None].expand_as(verdikty)
    spravne = ((verdikty > 0).float() == yy).float().detach()
    return (F.binary_cross_entropy_with_logits(final, y)
            + 0.5 * F.binary_cross_entropy_with_logits(verdikty, yy)
            + 0.5 * F.binary_cross_entropy_with_logits(stopy, spravne))


@torch.no_grad()
def zmer(model, ruzne, seed=10_000, n=10_000, davka=1000):
    model.eval()
    gen = torch.Generator().manual_seed(seed)
    logity, y, k, ref = [], [], [], {}
    for _ in range(n // davka):
        d = svet(davka, gen)
        final, *_ = model(d, poradi_zdroju(davka, gen, ruzne))
        logity.append(final), y.append(d["y"]), k.append(d["k"])
        for nazev, h in pravidla(d).items():
            ref[nazev] = ref.get(nazev, 0.0) + h / (n // davka)
    logity, y, k = torch.cat(logity), torch.cat(y), torch.cat(k)
    p = torch.sigmoid(logity)
    vysl = {"presnost": ((logity > 0).float() == y).float().mean().item(),
            "brier": ((p - y) ** 2).mean().item(), "pravidla": ref}
    for h in range(1, MAX_HOP + 1):
        vysl[f"presnost_k{h}"] = ((logity > 0).float() == y)[k == h].float().mean().item()

    # pořadí: mezi hypotézami je pravdivých jen 10 %; kolik z 5 % nejlépe hodnocených je pravdivých
    gen = torch.Generator().manual_seed(seed + 1)
    logity, y = [], []
    for _ in range(n // davka):
        d = svet(davka, gen, podil_pravdivych=0.1)
        logity.append(model(d, poradi_zdroju(davka, gen, ruzne))[0]), y.append(d["y"])
    logity, y = torch.cat(logity), torch.cat(y)
    vysl["pravdivych_v_nejlepsich_5pct"] = y[logity.argsort(descending=True)[: n // 20]].mean().item()

    # zastavení: kolik průchodů se ušetří a co to stojí
    vysl["zastaveni"] = []
    for prah in (0.6, 0.8, 0.9, 0.95):
        gen = torch.Generator().manual_seed(seed)
        ok, pouz, kk = [], [], []
        for _ in range(n // davka):
            d = svet(davka, gen)
            final, _, _, pouzito = model(d, poradi_zdroju(davka, gen, ruzne), prah_stop=prah)
            ok.append((final > 0).float() == d["y"]), pouz.append(pouzito.float().mean(1)), kk.append(d["k"])
        ok, pouz, kk = torch.cat(ok), torch.cat(pouz), torch.cat(kk)
        vysl["zastaveni"].append({"prah": prah, "presnost": ok.float().mean().item(),
                                  "pruchodu": pouz.mean().item(),
                                  **{f"pruchodu_k{h}": pouz[kk == h].mean().item() for h in range(1, MAX_HOP + 1)}})
    model.train()
    return vysl


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--varianta", default="plna", choices=VARIANTY)
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--kroky", type=int, default=3000)
    ap.add_argument("--davka", type=int, default=128)
    ap.add_argument("--sirka", type=int, default=64)
    ap.add_argument("--lr", type=float, default=2e-3)
    ap.add_argument("--vystup", default=str(pathlib.Path(__file__).parent / "vysledky"))
    a = ap.parse_args()

    torch.set_num_threads(1)
    torch.manual_seed(a.seed)
    pruchodu, cislo, db, cteni, prenos, ruzne = VARIANTY[a.varianta]
    model = V0(a.sirka, pruchodu, cislo, db, cteni, prenos)
    opt = torch.optim.AdamW(model.parameters(), lr=a.lr, weight_decay=0.01)
    plan = torch.optim.lr_scheduler.LambdaLR(
        opt, lambda i: min(1.0, (i + 1) / 200) * 0.5 * (1 + math.cos(math.pi * min(1.0, i / a.kroky))))
    gen = torch.Generator().manual_seed(a.seed)
    t0, prubeh = time.time(), []
    for i in range(1, a.kroky + 1):
        d = svet(a.davka, gen)
        final, verdikty, stopy, _ = model(d, poradi_zdroju(a.davka, gen, ruzne))
        z = ztrata(final, verdikty, stopy, d["y"])
        opt.zero_grad()
        z.backward()
        nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        opt.step()
        plan.step()
        if i % 250 == 0 or i == a.kroky:
            presnost = ((final > 0).float() == d["y"]).float().mean().item()
            prubeh.append((i, round(z.item(), 4), round(presnost, 3)))
            print(f"{a.varianta} seed {a.seed} krok {i:5d} ztráta {z.item():.3f} přesnost dávky {presnost:.2f} "
                  f"({time.time() - t0:.0f} s)", flush=True)

    vysl = zmer(model, ruzne)
    vysl.update(varianta=a.varianta, seed=a.seed, kroky=a.kroky, davka=a.davka, sirka=a.sirka,
                parametru=sum(p.numel() for p in model.parameters()), sekund=round(time.time() - t0),
                prubeh=prubeh)
    cil = pathlib.Path(a.vystup)
    cil.mkdir(parents=True, exist_ok=True)
    (cil / f"{a.varianta}_seed{a.seed}.json").write_text(json.dumps(vysl, indent=1, ensure_ascii=False))
    print(f"{a.varianta} seed {a.seed}: přesnost {vysl['presnost']:.3f} "
          f"(k=1 {vysl['presnost_k1']:.3f}, k=2 {vysl['presnost_k2']:.3f}, k=3 {vysl['presnost_k3']:.3f})")


if __name__ == "__main__":
    main()
