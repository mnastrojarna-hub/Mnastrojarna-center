set -eu
python setup.py "$1"
python ../r12/engines.py
build(){ g++ -iquote . -O3 -std=c++17 -fno-strict-aliasing "$1.cpp" -o "$2"; }
build fit fit
./fit 110000 train.bin
build ../r11/pack pack
./pack 8
mv 8.micro train-8.dat
build ../r12/router router
./router
build ../r13/learn learn
./learn 8
bash trees.sh
bash bench.sh
cat bench.csv
python - <<'PY'
import csv
rows=list(csv.DictReader(open('bench.csv')))
assert len(rows)==18
for r in rows:
 assert 1<float(r['bpb'])<3 and 0<float(r['top1'])<1
PY
