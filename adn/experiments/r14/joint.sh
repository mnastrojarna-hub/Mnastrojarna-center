set -eu
python joint.py
g++ -iquote . -O3 -std=c++17 -fno-strict-aliasing -DLEAVES=16 joint.cpp -o joint
echo memory,mask,k,step,bytes,rss_kib,seconds,hash,bpb,top1 > joint.csv
for n in 1 2;do
 if [ "$n" = 1 ];then set -- "0 0 8 -1" "1 0 64 -1" "7 0 8 -1" "7 2 8 -1" "7 0 8 0" "7 0 8 1";else set -- "7 0 8 1" "7 0 8 0" "7 2 8 -1" "7 0 8 -1" "1 0 64 -1" "0 0 8 -1";fi
 for args in "$@"; do ./joint $args >> joint.csv;done
done
