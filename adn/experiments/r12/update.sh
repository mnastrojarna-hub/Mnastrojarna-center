set -eu
g++ -O3 -std=c++17 -fno-strict-aliasing update.cpp -o update
echo limit,k,step,batch,slot,mean_k,active_MB,allocated_MB,rss_kib,switch,loads,moved_MB,seconds,bpb,hold_bpb > update.csv
for l in 4 8;do
 ./update $l -2 65 256 0 >> update.csv
 for k in 0 1 2;do for step in 65 8;do ./update $l $k $step 256 0 >> update.csv;done;done
done
for b in 256 32;do for step in 65 8;do ./update 4 0 $step $b 1 >> update.csv;done;done
