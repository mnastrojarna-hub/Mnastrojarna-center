set -eu
python index.py
echo size,mask,k,step,bytes,rss_kib,seconds,hash,bpb,top1 > bench.csv
for n in 16 32 64;do
 g++ -iquote . -O3 -std=c++17 -fno-strict-aliasing -DLEAVES=$n bench.cpp -o bench$n
 if [ "$n" = 16 ];then
  for m in 0 1 3 7;do ./bench16 $m 0 8 >>bench.csv;done
  for m in 1 7;do ./bench16 $m 0 64 >>bench.csv;done
 fi
 for k in 1 2 4;do ./bench$n 7 $k 8 >>bench.csv;done
 ./bench$n 7 2 32 >>bench.csv
done
