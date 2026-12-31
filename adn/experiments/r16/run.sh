set -eu
export OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 OMP_NUM_THREADS=1
# Run after r15/broad.sh
test -e data || ln -s ../r15/data data
g++ -O3 -shared -fPIC ../r15/memory.cpp -o memory.so
g++ -O3 -shared -fPIC grow.cpp -o grow.so
for seed in 17 41 89; do
  python run.py "$seed" long
  python run.py "$seed" wide
  python growth.py "$seed" small
  python growth.py "$seed" big
  python cycle.py "$seed"
  python sleep.py "$seed"
  python local.py "$seed"
  python subtree.py "$seed"
done
python verify.py
python language.py
python summarize.py
