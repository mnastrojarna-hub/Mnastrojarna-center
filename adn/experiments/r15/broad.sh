set -eu
export OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 OMP_NUM_THREADS=1
bash fetch.sh
sha256sum -c sources.sha256
(cd ../r04 && bash fetch.sh && python prepare.py)
python vision.py
python lessons.py
python qa.py
g++ -O3 -shared -fPIC memory.cpp -o memory.so
python multi.py
python multi.py --pressure
python exact.py
python summarize.py
python corpus.py
g++ -O3 write.cpp -o writer
./writer >write.csv 2>samples.txt
