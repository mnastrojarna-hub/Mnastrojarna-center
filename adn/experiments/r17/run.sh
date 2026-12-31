set -eu
export OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 OMP_NUM_THREADS=1
(cd ../r15 && bash fetch.sh && sha256sum -c sources.sha256)
test -e data || ln -s ../r15/data data
mkdir -p model
for f in config.json model.safetensors tokenizer.json;do
 test -s model/$f || curl --retry 3 -fsSL "https://huggingface.co/distilbert/distilbert-base-cased-distilled-squad/resolve/564e9b582944a57a3e586bbb98fd6f0a4118db7f/$f" -o model/$f
done
sha256sum -c hashes.txt
python prepare.py
python capacity.py
python reader.py
python word.py
rm -f routing.npz
python route.py
python analyze.py
