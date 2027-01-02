// Protokol bez deníku, který si u dokumentu bez zakázky vede jen CLI (KT28-20): prohlížeč ho nemá, jinak se protokoly shodují.
const JOURNAL = / · (?:deník Z\S+ vede MCAD sám, původ doloží: zakázka ověřit; zakázku se zadáním začni|MCAD keeps journal Z\S+ by itself, proof of origin: job verify; start a job with a brief|MCAD führt das Journal Z\S+ selbst, Herkunftsnachweis: auftrag prüfen; Auftrag mit Vorgabe beginnen): /g;
const NONE = / · (?:bez zakázky: výstup nedostane doklad původu – začni|no job: the output gets no proof of origin – start|ohne Auftrag: die Ausgabe erhält keinen Herkunftsnachweis – beginne): /g;
// Rada k nepostavenému prvku (ZV28) má strop 8 s: na vytíženém stroji prověří méně hran a přizná to (cut=1) – hrany se neporovnávají, hodnota a příkaz ano.
const advice = (s) => s.replace(/(= L\S+ featurefix [^\n]*?) edges=\S+/g, '$1').replace(/(= L\S+ featurefix [^\n]*?) cut=1/g, '$1')
  .replace(/^( {2}„[^“\n]*“: [^\n]* neprojde u hran) [^\n]*$/gm, '$1 #').replace(/^ {2}hledání skončilo po [^\n]*\n/gm, '');
module.exports = (s) => advice(s.replace(/ journal=Z\S+/g, '').replace(JOURNAL, ' · # ').replace(NONE, ' · # '));
