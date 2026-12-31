set -eu
ulimit -s 32768
sed 's/for(int j=0;j<HEADS;j++)fit(sub\[j\],tree.model.low\[j\],k);/for(int j=0;j<HEADS;j++){ if(sub[j].empty())sub[j].push_back(tree.model.top[j]);fit(sub[j],tree.model.low[j],k);}/' train.cpp > large.cpp
g++ -iquote . -O3 -std=c++17 -fno-strict-aliasing -DLEAVES=128 large.cpp -o large
./large
mv nodes.csv nodes128.csv
mv tree.dat tree128.dat
g++ -iquote . -O3 -std=c++17 -fno-strict-aliasing -DLEAVES=128 bench.cpp -o bench128
head -1 bench.csv > xl.csv
for k in 1 2 4;do ./bench128 7 $k 8 >>xl.csv;done
