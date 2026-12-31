set -eu
export OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 OMP_NUM_THREADS=1
bash core.sh
g++ -std=c++17 -O3 transfer.cpp -o transfer
./transfer >transfer.csv
python relations.py
python failures.py
for i in 17 41 89;do
 python neural.py "$i"
 python neural.py "$i" --extended
done
python summarize.py
