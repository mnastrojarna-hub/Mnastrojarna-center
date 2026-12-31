set -eu
python micro.py
for name in pack micro;do g++ -O3 -std=c++17 -fno-strict-aliasing "$name.cpp" -o "$name";done
head -1 runs.csv > micro.csv
for n in 1 2 4 8 16 32;do
 ./pack "$n"
 ./micro "$n" 1 |tee -a micro.csv
done
python - <<'PY'
import csv
rows=list(csv.DictReader(open('micro.csv')))
assert len(rows)==6
for a,b in zip(rows,list(csv.DictReader(open('runs.csv')))[3::2]):
 for key in ('limit','hash','top1','bpb'):assert a[key]==b[key],key
PY
