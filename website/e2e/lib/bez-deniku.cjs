// Protokol bez deníku, který si u dokumentu bez zakázky vede jen CLI (KT28-20): prohlížeč ho nemá, jinak se protokoly shodují.
const JOURNAL = / · (?:deník Z\S+ vede MCAD sám, původ doloží: zakázka ověřit; zakázku se zadáním začni|MCAD keeps journal Z\S+ by itself, proof of origin: job verify; start a job with a brief|MCAD führt das Journal Z\S+ selbst, Herkunftsnachweis: auftrag prüfen; Auftrag mit Vorgabe beginnen): /g;
const NONE = / · (?:bez zakázky: výstup nedostane doklad původu – začni|no job: the output gets no proof of origin – start|ohne Auftrag: die Ausgabe erhält keinen Herkunftsnachweis – beginne): /g;
module.exports = (s) => s.replace(/ journal=Z\S+/g, '').replace(JOURNAL, ' · # ').replace(NONE, ' · # ');
