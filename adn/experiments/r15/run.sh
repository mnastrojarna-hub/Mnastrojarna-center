set -eu
data=$(realpath "$1")
python prepare.py "$data"
(
cd ../r14
sed '/^bash trees.sh/,$d' run.sh > for15.sh
bash for15.sh "$data"
python build.py
python index.py
g++ -iquote . -O3 -std=c++17 -fno-strict-aliasing -DLEAVES=16 train.cpp -o fitTree
./fitTree
mv tree.dat tree16.dat
sed '/-DLEAVES=128 bench.cpp/,$d' xl.sh > for15xl.sh
bash for15xl.sh
)
cp ../r14/{tree16.dat,tree128.dat,res8-0-0.bin,res8-1-0.bin,router.bin,train-8.dat,labels.bin} .
cmp train.bin ../r14/train.bin
bash scale.sh
python - <<'PY'
import csv
rows=list(csv.DictReader(open('scale.csv')))
assert len(rows)==6
for i,bpb in [(0,1.721564756),(3,1.724427544)]:assert abs(float(rows[i]['bpb'])-bpb)<.00001
PY
