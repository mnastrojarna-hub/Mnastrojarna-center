"""One row for every tested design. Intervals use only the six-seed follow-up."""

from analysis import *

labels = {
    "superior": "Přínos nad 1 bod",
    "close": "V pásmu ±1 bod",
    "uncertain": "Nerozhodnuto",
    "reference": "Referenční volba",
    "inferior": "Ztráta přes 1 bod",
}


def ledger():
    a = pd.read_csv(ROOT / "shortlist.csv").set_index("id")
    b = pd.read_csv(ROOT / "fixed_comparison.csv").set_index("id")
    allrows = b.join(a.post_val.mul(100).rename("validace"), how="outer")
    assert len(allrows) == 44
    allrows = allrows.sort_values(
        ["post_test", "validace"], ascending=False, na_position="last"
    )
    result = [
        "# Přehled všech variant R05",
        "",
        "Pořadí vychází z průměru přes deset úloh. Sloupec validace používá tři úvodní semena. Sloupec test používá šest nových semen po konsolidaci. Prázdný výsledek znamená, že k tomuto měření nedošlo. Intervaly jsou rozdíly v bodech oproti fixed-256-16. Poznámka upozorňuje na dílčí ztrátu nad 3 body nebo zhoršení zapomínání nad 2 body. Rozhodnutí, kterou variantu rozvíjet, je v [závěrech](README.md).",
        "",
        "[Význam názvů a metrik](METHODS.md)",
        "",
        "| Model | Validace % | Test % | 95% interval rozdílu | Výsledek | Poznámka |",
        "|---|---:|---:|---:|---|---|",
    ]

    def fmt(x):
        return "—" if pd.isna(x) else f"{x:.2f}".replace(".", ",")

    for arch, r in allrows.iterrows():
        interval = "—" if pd.isna(r.low) else f"{fmt(r.low)} až {fmt(r.high)}"
        alert = []
        if r.worst_delta < -3:
            alert.append(f"{r.worst_task} {fmt(r.worst_delta)}")
        if r.forget_delta > 2:
            alert.append("zapomínání +" + fmt(r.forget_delta))
        verdict = labels.get(r.verdict, "Jen první série")
        result.append(
            f'| {arch} | {fmt(r.validace)} | {fmt(r.post_test)} | {interval} | {verdict} | {", ".join(alert)} |'
        )
    (ROOT / "BRANCHES.md").write_text("\n".join(result) + "\n")


if __name__ == "__main__":
    ledger()
