set -eu
python data.py "$1"
for name in build serve;do g++ -O3 -std=c++17 -fno-strict-aliasing "$name.cpp" -o "$name";done
./build 110000 | tee main.csv
bash bench.sh
python check.py
