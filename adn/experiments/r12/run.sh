set -eu
bash fit.sh "$1"
python engines.py
g++ -std=c++17 -O3 router.cpp -o router
./router
g++ -std=c++17 -O3 -fno-strict-aliasing sweep.cpp -o sweep
./sweep
python check.py
