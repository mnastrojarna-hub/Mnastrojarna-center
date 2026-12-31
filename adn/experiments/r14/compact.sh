set -eu
python compact.py
for file in train_global lookup;do g++ -iquote . -O3 -std=c++17 -fno-strict-aliasing -DLEAVES=16 $file.cpp -o $file;done
./train_global
head -1 joint.csv > compact.csv
for m in -1 0 1;do
 ./lookup 0 0 8 $m >> compact.csv
 ./lookup 1 0 64 $m >> compact.csv
 ./lookup 7 0 8 $m >> compact.csv
 ./lookup 7 2 8 $m >> compact.csv
done
