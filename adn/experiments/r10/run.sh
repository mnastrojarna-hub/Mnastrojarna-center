set -eu
g++ -std=c++17 -O3 -Wall raster.cpp -o raster
echo seed,depth,slots,abstract,direct,cells,edges,bpb,seen,novel,novel_n,accuracy,hit,fp_ops,probes,bytes,peak_kib,train_sec,eval_us,greedy_us > raster.csv
for seed in 901 902 903; do
 for cfg in '5 0 0 1' '5 0 0 0' '5 256 0 0' '5 4096 0 0' '5 16384 0 0' '5 0 1 0' '5 4096 1 0' '7 0 0 0' '7 4096 0 0'; do
    ./raster "$seed" $cfg >>raster.csv
 done
done
