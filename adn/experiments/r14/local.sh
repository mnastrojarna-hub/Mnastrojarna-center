set -eu
bash xl.sh
python stream.py
for file in long stream memory;do
 g++ -iquote . -O3 -std=c++17 -fno-strict-aliasing $file.cpp -o run_$file
 ./run_$file
done
bash joint.sh
bash compact.sh
bash repeat.sh
python report.py
