set -eu
g++ -I. -std=c++17 -O3 -fno-strict-aliasing eval.cpp -o eval
echo limit,z,mode,bytes,bpb,bpb590,hit,two,three > sweep.csv
for l in 4 8 16;do for z in 0 1 2;do ./eval $l $z >> sweep.csv;done;done
