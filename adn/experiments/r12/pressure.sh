set -eu
python pressure.py
g++ -O3 -std=c++17 -fno-strict-aliasing pressure.cpp -o pressure
echo "$(head -1 gen.csv),drop,read_bytes" > pressure.csv
for n in 4 8;do
 ./pressure $n 0 7000 0 0 >> pressure.csv
 ./pressure $n 8 7000 1 0 >> pressure.csv
 ./pressure $n 8 7000 1 1 >> pressure.csv
done
