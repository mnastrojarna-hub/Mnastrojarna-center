set -eu
g++ -iquote . -std=c++17 -O3 -fno-strict-aliasing speed.cpp -o speed
echo l,mask,k,bytes,rss_kib,seconds,hash > speed.csv
for l in 4 8 16;do ./speed $l 0 0 >> speed.csv; ./speed $l 7 0 >> speed.csv;done
for k in 1 2 4;do ./speed 8 7 $k >> speed.csv;done
