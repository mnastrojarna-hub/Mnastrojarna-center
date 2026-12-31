set -eu
echo limit,fast,bytes,rss_kib,disk_bytes,hint,cold_s,score_s,gen_s,bpb,top1,hash,major_faults > runs.csv
for l in 0 1 2 4 8 16 32;do
 for f in 0 1;do ./serve "$l" "$f" | tee -a runs.csv;done
done
