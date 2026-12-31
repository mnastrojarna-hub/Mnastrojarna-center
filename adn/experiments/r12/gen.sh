set -eu
python gen.py
g++ -O3 -std=c++17 -fno-strict-aliasing gen.cpp -o gen
echo limit,step,batch,slot,allocated_MB,rss_kib,loads,moved_MB,seconds,hash > gen.csv
for l in 4 8;do
 ./gen $l 0 7000 0 >> gen.csv
 ./gen $l 65 7000 0 >> gen.csv
 ./gen $l 8 7000 0 >> gen.csv
 ./gen $l 8 7000 1 >> gen.csv
done
