set -eu
echo heads,leaves,mode,targets,occupied,local_rules,all_rules,tree_bytes,leaf_hit,shared_bpb,top_bpb,bpb,top1 > scale.csv
for n in 16 128;do
 g++ -iquote ../r14 -O3 -std=c++17 -fno-strict-aliasing -DLEAVES=$n scale.cpp -o scale$n
 ./scale$n | tee -a scale.csv
done
