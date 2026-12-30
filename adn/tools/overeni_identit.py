#!/usr/bin/env python3
"""Ověření matematických tvrzení z oponentury (docs/01-oponentura.md, kap. 3).

Nic se tu netrénuje. Skript jen numericky ověřuje identity, které platí pro
JAKÉKOLI hodnoty vah, a počítá tabulky parametrů a výpočetní ceny.

Spuštění:  python3 adn/tools/overeni_identit.py      (stačí numpy)
"""
from __future__ import annotations

import numpy as np

rng = np.random.default_rng(0)


def nadpis(text: str) -> None:
    print("\n" + "=" * 78 + "\n" + text + "\n" + "=" * 78)


# ---------------------------------------------------------------------------
# Značení (stejné jako v dokumentu)
#   d  šířka modelu (latentní dimenze)        h  šířka skryté vrstvy FFN (4d)
#   D  počet směrů                            K  počet sdílených bází
#   r  hodnost (rank) jedné báze, je-li nízkorozměrná
#   W(s) = W0 + sum_k alpha[s,k] * B_k        p  váhy routeru přes směry
# ---------------------------------------------------------------------------
d, h, D, K, r = 32, 128, 8, 4, 8

W0 = rng.normal(size=(h, d))
B = rng.normal(size=(K, h, d))                    # plné báze
alpha = rng.normal(size=(D, K))                   # koeficienty směrů
x = rng.normal(size=(d,))

W_smer = W0[None] + np.einsum("sk,khd->shd", alpha, B)   # D matic W(s)

# --- Identita 1: vážené sloučení směrů = jedna matice s K koeficienty --------
nadpis("1) Sloučení směrů se zhroutí na K čísel:  c = alpha^T p")

def top2(logity: np.ndarray) -> np.ndarray:
    """Hlavní + vedlejší směr: dva největší, váhy přes softmax, zbytek 0."""
    p = np.zeros_like(logity)
    i = np.argsort(logity)[-2:]
    e = np.exp(logity[i] - logity[i].max())
    p[i] = e / e.sum()
    return p

for nazev, p in [
    ("měkké váhy přes všech 8 směrů", np.exp(l := rng.normal(size=D)) / np.exp(l).sum()),
    ("hlavní + vedlejší směr (top-2)", top2(rng.normal(size=D))),
]:
    y_smery = np.einsum("s,shd,d->h", p, W_smer, x)       # sum_s p_s * W(s) x
    c = alpha.T @ p                                       # K čísel
    y_baze = W0 @ x + np.einsum("k,khd,d->h", c, B, x)    # (W0 + sum_k c_k B_k) x
    print(f"  {nazev:32s} max. odchylka = {np.abs(y_smery - y_baze).max():.2e}")

# Kolik "nezávislých" směrů existuje? Hodnost rozdílů W(s) - W0.
delta = (W_smer - W0[None]).reshape(D, -1)
print(f"  počet směrů D = {D}, počet bází K = {K}  ->  "
      f"hodnost množiny {{W(s) - W0}} = {np.linalg.matrix_rank(delta)}  (nikdy víc než K)")
for D_test in (16, 64, 400):
    a = rng.normal(size=(D_test, K))
    dl = np.einsum("sk,khd->shd", a, B).reshape(D_test, -1)
    print(f"  D = {D_test:3d} směrů se stejnými K = {K} bázemi  ->  hodnost = "
          f"{np.linalg.matrix_rank(dl)}")

# --- Identita 2: nízkorozměrné báze = hradlovaná úzká boční větev ------------
nadpis("2) Nízkorozměrné báze:  W(x) x = W0 x + U [ (c ⊗ 1_r) ⊙ (V^T x) ]")
U = rng.normal(size=(K, h, r))
V = rng.normal(size=(K, d, r))
B_lr = np.einsum("khr,kdr->khd", U, V)                    # B_k = U_k V_k^T
p = top2(rng.normal(size=D))
c = alpha.T @ p
y_matice = (W0 + np.einsum("k,khd->hd", c, B_lr)) @ x     # postavit matici, pak násobit
Uc = U.transpose(1, 0, 2).reshape(h, K * r)               # [U_1 | U_2 | ... ]
Vc = V.transpose(1, 0, 2).reshape(d, K * r)
y_vetev = W0 @ x + Uc @ (np.repeat(c, r) * (Vc.T @ x))    # žádná matice na token
print(f"  max. odchylka = {np.abs(y_matice - y_vetev).max():.2e}")
print(f"  boční větev má šířku K*r = {K * r} (model má d = {d}, FFN h = {h})")

# --- 3) Obyčejná FFN už vstupem řízená je --------------------------------------
nadpis("3) Standardní ReLU FFN: kolik různých lineárních zobrazení použije?")
W1 = rng.normal(size=(h, d)) / np.sqrt(d)
W2 = rng.normal(size=(d, h)) / np.sqrt(h)
X = rng.normal(size=(10_000, d))
maska = (X @ W1.T) > 0                                    # které neurony jsou zapnuté
y_ffn = np.maximum(X @ W1.T, 0) @ W2.T
i = 123                                                    # y = W2 diag(maska(x)) W1 x
y_lin = (W2 * maska[i]) @ W1 @ X[i]
print(f"  FFN(x) == W2·diag(maska(x))·W1·x   max. odchylka = {np.abs(y_ffn[i] - y_lin).max():.2e}")
ruznych = len({m.tobytes() for m in np.packbits(maska, axis=1)})
print(f"  10 000 náhodných vstupů -> {ruznych} různých masek = různých lineárních zobrazení")
print(f"  (h = {h} neuronů = {h} naučených 'směrů', každý se zapíná podle vstupu)")

# --- 4) Tabulky parametrů a výpočetní ceny (jen FFN část jedné vrstvy) -------
nadpis("4) Parametry a násobení na token — FFN část JEDNÉ vrstvy")

T_DAVKA = 4096   # tokenů v jedné dávce (např. 32 sekvencí × 128); mezi ně se rozpočítá sestavení matic


def ffn(d: int, h: int) -> tuple[int, int, int]:
    """Obyčejná FFN d -> h -> d: (parametry, násobení na token, čísel v paměti na matice)."""
    return 2 * d * h + h + d, 2 * d * h, 2 * d * h


def adn_plne_vetve(d, h, D, K, vetvi):
    """Plné báze. Matice všech D směrů se sestaví JEDNOU na dávku (nezávisí na vstupu),
    každý token pak projde jen `vetvi` vybranými směry (2 = hlavní + vedlejší, 1 = jen hlavní)."""
    par = (1 + K) * 2 * d * h + h + d + 2 * D * K + D * d
    sestaveni = D * K * 2 * d * h / T_DAVKA              # rozpočítáno na token
    return par, round(vetvi * 2 * d * h + D * d + sestaveni), D * 2 * d * h


def adn_plne_michani(d, h, D, K):
    """Plné báze, váhy se míchají zvlášť pro každý token (měkké sloučení ve vahách)."""
    par = (1 + K) * 2 * d * h + h + d + 2 * D * K + D * d
    return par, (1 + K) * 2 * d * h + D * d, (1 + K) * 2 * d * h


def adn_lr_michani(d, h, D, K, r):
    """Nízkorozměrné báze hodnosti r, sloučení ve vahách (jeden průchod)."""
    par = 2 * d * h + h + d + 2 * K * r * (d + h) + 2 * D * K + D * d
    return par, 2 * d * h + 2 * K * r * (d + h) + D * d, 2 * d * h + 2 * K * r * (d + h)


def adn_lr_vetve(d, h, D, K, r):
    """Nízkorozměrné báze, hlavní + vedlejší větev zvlášť přes nelinearitu.
    W1·x a V1ᵀ·x jsou oběma větvím společné, zbytek se počítá dvakrát."""
    par = 2 * d * h + h + d + 2 * K * r * (d + h) + 2 * D * K + D * d
    kr = K * r
    return par, 3 * d * h + 3 * kr * d + 4 * kr * h + D * d, 2 * d * h + 2 * kr * (d + h)


d, D, K, r = 128, 8, 4, 8
h = 4 * d
p0, f0, m0 = ffn(d, h)
print(f"  nastavení: d = {d}, h = {h}, D = {D} směrů, K = {K} bází, r = {r}, dávka {T_DAVKA} tokenů\n")
print(f"  {'varianta (stejná šířka jako Transformer)':50s}{'parametry':>11s}{'×':>6s}"
      f"{'násobení':>10s}{'×':>6s}{'paměť ×':>9s}")

VARIANTY = [
    ("standardní FFN (Transformer)", lambda hh: ffn(d, hh)),
    ("8 nezávislých FFN, 2 aktivní (klasická MoE)",
     lambda hh: (D * ffn(d, hh)[0] + D * d, 2 * ffn(d, hh)[1] + D * d, D * ffn(d, hh)[2])),
    ("ADN plné báze, hlavní + vedlejší větev", lambda hh: adn_plne_vetve(d, hh, D, K, 2)),
    ("ADN plné báze, jen jeden směr na token", lambda hh: adn_plne_vetve(d, hh, D, K, 1)),
    ("ADN plné báze, míchání vah pro každý token", lambda hh: adn_plne_michani(d, hh, D, K)),
    (f"ADN nízkorozm. báze (K·r={K * r}), míchání vah", lambda hh: adn_lr_michani(d, hh, D, K, r)),
    (f"ADN nízkorozm. báze (K·r={K * r}), hlavní + vedlejší", lambda hh: adn_lr_vetve(d, hh, D, K, r)),
]
for nazev, f in VARIANTY:
    par, flop, mem = f(h)
    print(f"  {nazev:50s}{par:11,d}{par / p0:6.2f}{flop:10,d}{flop / f0:6.2f}{mem / m0:9.2f}")
print("\n  'paměť ×' = kolik čísel musí být při výpočtu v paměti jako matice, proti jedné FFN.\n"
      "  U plných bází s větvemi je to všech D sestavených matic: úspora je na disku, ne v RAM/VRAM.")

print(f"\n  {'co se stane, když se šířka FFN upraví tak, aby se ADN vyrovnala Transformeru':s}")
print(f"  {'varianta':50s}{'stejné parametry':>24s}{'stejný výpočet':>24s}")
print(f"  {'':50s}{'h':>8s}{'výpočet ×':>16s}{'h':>8s}{'parametry ×':>16s}")
for nazev, f in VARIANTY[1:]:
    hp = max((hh for hh in range(1, 4 * h) if f(hh)[0] <= p0), default=0)
    hf = max((hh for hh in range(1, 4 * h) if f(hh)[1] <= f0), default=0)
    print(f"  {nazev:50s}{hp:8d}{f(hp)[1] / f0:16.2f}{hf:8d}{f(hf)[0] / p0:16.2f}")
print(f"  (Transformer má h = {h}; 'h' je šířka FFN, kterou si daná varianta může dovolit)")

# Cena routeru vůči FFN: D*d  proti  8*d^2
nadpis("5) Cena routeru vůči FFN:  D·d / (8·d²) = D / (8·d)")
print(f"  {'d':>6s}" + "".join(f"{'D=' + str(DD):>10s}" for DD in (8, 16, 64, 128, 400)))
for dd in (128, 256, 512, 1024, 4096):
    print(f"  {dd:6d}" + "".join(f"{100 * DD / (8 * dd):9.1f}%" for DD in (8, 16, 64, 128, 400)))

# Kapacitní strop
nadpis("6) Kapacitní strop: kolik bitů na parametr by vyžadovala komprese")
BITU_NA_PARAMETR = 2.0   # naměřeno v arXiv:2404.05405 na umělých datech; předpoklad, ne zákon
print(f"  předpoklad: velký model ukládá cca {BITU_NA_PARAMETR:.0f} bity znalostí na parametr")
for komprese in (2, 4, 10, 16, 100, 400):
    potreba = BITU_NA_PARAMETR * komprese
    verdikt = ("víc než 32 bitů čísla float32 -> nemožné" if potreba > 32
               else "absolutní strop čísla float32" if potreba == 32
               else "nad hranicí 16bitových čísel" if potreba > 16
               else "nad hranicí 8bitových čísel" if potreba > 8
               else "strop osmibitových parametrů" if potreba == 8
               else "principiálně možné (dvojnásobek naměřeného)")
    print(f"  komprese {komprese:4d}×  ->  {potreba:6.0f} bitů/parametr   {verdikt}")

# --- 7) Původní myšlenka: stejné neurony, jiný směr ---------------------------
nadpis("7) Původní myšlenka (docs/03): stejné neurony použité ve více směrech")

N, SMERU = 256, 32

# (a) Nezávislé váhy pro každý směr: počítání
print("  (a) každý směr má vlastní váhy")
print(f"      {N} neuronů × {N} vstupů × {SMERU} směrů = {N * N * SMERU:,d} vah")
print(f"      {N * SMERU} neuronů × {N} vstupů × 1 směr   = {N * SMERU * N:,d} vah   -> totéž; neurony nic nestojí")

# (b) Stejné váhy, směr je jen pootočení: W_s = P_sᵀ · W · P_s  (P_s pevné, bez parametrů)
W = rng.normal(size=(N, N)) / np.sqrt(N)
sv0 = np.linalg.svd(W, compute_uv=False)
nejvetsi = 0.0
for _ in range(SMERU):
    P, _ = np.linalg.qr(rng.normal(size=(N, N)))                 # náhodné pootočení
    nejvetsi = max(nejvetsi, np.abs(np.linalg.svd(P.T @ W @ P, compute_uv=False) - sv0).max())
print("\n  (b) stejné váhy, směr = pootočení téže sítě")
print(f"      singulární čísla {SMERU} pootočených matic se od původní liší nejvýš o {nejvetsi:.1e}")
print("      -> je to pokaždé totéž zobrazení viděné z jiného úhlu; nová informace žádná")

# (c) Jedna sada čísel má nést několik nezávislých sad vah najednou (superpozice s klíči ±1)
print("\n  (c) jedna sada čísel nese několik nezávislých sad vah najednou")
print(f"      {'počet sad':>10s}{'chyba při vybrání jedné sady':>32s}{'teorie √(sad − 1)':>22s}")
for sad in (1, 2, 4, 8, 32):
    vahy = rng.normal(size=(sad, N, N))
    klice = rng.choice([-1.0, 1.0], size=(sad, N, N))
    ulozeno = (vahy * klice).sum(axis=0)                         # N×N čísel drží `sad` sad
    vybrano = ulozeno * klice[0]
    chyba = np.linalg.norm(vybrano - vahy[0]) / np.linalg.norm(vahy[0])
    print(f"      {sad:10d}{chyba:32.2f}{np.sqrt(sad - 1):22.2f}")
print("      -> už u dvou sad je šum stejně velký jako signál: N čísel neunese 2N nezávislých čísel")
