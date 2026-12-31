set -eu
python io.py
g++ -O3 -std=c++17 -fno-strict-aliasing io.cpp -o io
echo requests,random,rep,initial,resident,read_bytes,seconds,hash > io.csv
for n in 1 16 256 7000;do for r in 0 1;do ./io "$n" "$r" >> io.csv; done;done
