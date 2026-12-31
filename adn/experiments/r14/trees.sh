set -eu
python build.py
for k in 16 32 64;do
 g++ -iquote . -O3 -std=c++17 -fno-strict-aliasing -DLEAVES=$k train.cpp -o fitTree
 ./fitTree
 mv tree.dat tree$k.dat
 mv nodes.csv nodes$k.csv
done
