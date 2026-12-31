set -eu
bash fetch.sh
python prepare.py
g++ -std=c++17 -O3 raster.cpp -o raster
./raster >raster.csv
python stress.py
g++ -std=c++17 -O3 check.cpp -o check
./check >stress.csv
cat raster.csv oracle.csv
python - <<'PY'
import csv
rows=list(csv.DictReader(open('raster.csv')))
assert len(rows)==21
assert all(float(r['all'])>99 for r in rows if r['mode']=='raster')
assert all(float(r['all'])<90 for r in rows if r['mode']=='one_step')
PY
