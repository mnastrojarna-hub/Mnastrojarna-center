# ADN R04 – čtyři uložené modely

Archiv obsahuje váhy série joint pro předem zvolené první semeno 71, kód pro načtení, kontrolní součty dat a výsledky. Trénovací data se stahují ze zdrojů uvedených v METHODS.md. Váhy jsou v PyTorch state_dict a slouží k inferenci. Neobsahují stav optimalizátoru ani historii přepojování. Soubory vah nemají samostatný slovník textů, proto je třeba zopakovat přípravu dat.

V čistém prostředí Linuxu s Pythonem 3.12 spusť z kořene rozbaleného archivu následující příkazy. Potřebuješ Bash, curl, sha256sum a internet na stažení dat. Přípravu stačí provést jednou.

```bash
python -m pip install torch==2.8.0 --index-url https://download.pytorch.org/whl/cpu
python -m pip install -r requirements.txt
export MKL_NUM_THREADS=1 OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
bash fetch.sh
python prepare.py
python check.py
python replay.py
```

Očekávaný výsledek je čtyřikrát PASS pro dense 256, grow 256, fixed 256 a grow 384, v libovolném pořadí. Skript ověří pět dílčích přesností a tři kombinované metriky proti řádkům raw v joint.csv. Povolený numerický rozdíl je 0,02 procentního bodu. Head pro jednotlivé úlohy vybírá program. Každý model potřebuje předzpracované vstupy ve stejném pořadí a kódování jako při trénování.
