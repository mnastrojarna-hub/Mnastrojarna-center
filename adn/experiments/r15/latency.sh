set -eu
python latency.py
echo size,mask,k,output_bytes,requests,first_ms,median_ms,p95_ms,p99_ms,hash > latency.csv
for n in 16 128;do
 g++ -iquote ../r14 -O3 -std=c++17 -fno-strict-aliasing -DLEAVES=$n latency.cpp -o lat
 if [ "$n" = 16 ];then ./lat 0 0 8 >> latency.csv;./lat 7 0 8 >> latency.csv;fi
 ./lat 7 2 8 >>latency.csv
done
