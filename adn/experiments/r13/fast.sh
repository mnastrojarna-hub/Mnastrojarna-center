set -eu
python fast.py
g++ -iquote . -O3 -std=c++17 -fno-strict-aliasing fast.cpp -o fast
head -1 speed.csv > fast.csv
for l in 4 8 16; do ./fast $l 7 0 >> fast.csv;done
for k in 1 2 4;do ./fast 8 7 $k >> fast.csv;done
python - <<'PY'
import csv
rows=list(csv.DictReader(open('speed.csv')))
for f in csv.DictReader(open('fast.csv')):
 assert any(all(row[k]==f[k] for k in ['l','mask','k','hash']) for row in rows)
PY
