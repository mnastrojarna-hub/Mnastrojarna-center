/**
 * Vlna 26 (V26-09): etalonová sada strojařského výkresu – syntetické díly typické pro nástrojárnu (žádná zákaznická data).
 * Každý díl = příkazy modelu; výkres vzniká jediným příkazem `výkres auto`. Bodování listu: score.ts; test: etalon-kernel.test.ts.
 */
export type Etalon = { id: string; name: string; /** příkazy modelu (bez výkresu) */ model: string[]; /** nejvyšší přípustný formát */ max: "A4" | "A3" | "A2"; /** řez / detail, který list musí mít */ need?: ("section" | "detail" | "iso")[] };

export const ETALON: Etalon[] = [
  {
    id: "hridel", name: "Hřídel se zápichem", max: "A4", need: ["detail"],
    model: ['nový díl "Hřídel"', "skica XZ: čára 0 0 0 14 1 15 40 15 40 13.9 41.1 13.9 41.1 15 50 15 50 20 80 20 80 10 109 10 110 9 110 0 0 0", "rotovat 360 osa X", "materiál 1.0503"],
  },
  {
    id: "hridel-dlouha", name: "Dlouhý hřídel", max: "A3",
    model: ['nový díl "Hřídel dlouhý"', "skica XZ: čára 0 0 0 15 60 15 60 20 240 20 240 15 300 15 300 0 0 0", "rotovat 360 osa X", "srazit 1 hrany kruhové", "materiál 1.0503"],
  },
  {
    id: "pouzdro", name: "Vodicí pouzdro s nákružkem", max: "A4", need: ["section"],
    model: ['nový díl "Pouzdro"', "válec 40 50", "válec 50 8", "díra 28 skrz v 0 0", 'funkční "Díra 1" H7', "materiál 1.2842"],
  },
  {
    id: "priruba", name: "Příruba", max: "A3", need: ["section"],
    model: ['nový díl "Příruba"', "válec 120 14", "válec 70 30", "díra 40 skrz v 0 0", "díra 9 skrz v 48 0 v 0 48 v -48 0 v 0 -48", "materiál 1.0570"],
  },
  {
    id: "deska", name: "Základová deska s dírami", max: "A4", need: ["section"],
    model: ['nový díl "Deska"', "kvádr 120 80 20", "díra 9 skrz v 15 15 v 105 15 v 15 65 v 105 65 zahloubení 15 8.6", "díra 10 skrz v 15 40 v 105 40", "díra závit M8 hloubka 16 v 45 40 v 75 40", "srazit 1 hrany horní", "materiál 1.2343"],
  },
  {
    id: "deska-velka", name: "Upínací deska 500", max: "A3",
    model: ['nový díl "Upínací deska"', "kvádr 500 200 30", "díra 18 skrz v 30 30 v 470 30 v 30 170 v 470 170", "díra 50 skrz v 250 100", "materiál 1.0570"],
  },
  {
    id: "kostka", name: "Malá deska 80×60×20", max: "A4",
    model: ['nový díl "Destička"', "kvádr 80 60 20", "díra 11 skrz v 20 30 v 60 30", "materiál 1.2312"],
  },
  {
    id: "striznik", name: "Střižník s hlavou", max: "A4",
    model: ['nový díl "Střižník"', "válec 16 5", "válec 10 71", "zaoblit 0.5 hrany kruhové spodní", "materiál 1.2379"],
  },
  {
    id: "striznice", name: "Střižnice", max: "A4", need: ["section"],
    model: ['nový díl "Střižnice"', "kvádr 80 60 25", "díra 10.1 skrz v 40 30", "díra 8 skrz v 12 12 v 68 48", "díra závit M8 skrz v 68 12 v 12 48", "materiál 1.2379"],
  },
  {
    id: "sloupek", name: "Vodicí sloupek", max: "A4",
    model: ['nový díl "Vodicí sloupek"', "válec 25 160", "srazit 2 hrany kruhové", 'funkční "Válec 1" h6', "materiál 1.7131"],
  },
  {
    id: "kolo", name: "Ozubené kolo", max: "A4", need: ["section"],
    model: ['nový díl "Kolo"', "kolo čelní m 2 z 24 šířka 20 díra 20", "materiál 1.7131"],
  },
  {
    id: "drzak", name: "Držák ve tvaru L", max: "A4",
    model: ['nový díl "Držák"', "kvádr 80 50 12", "kvádr 12 50 60", "díra 9 skrz v 40 25 v 65 25", "materiál 1.0570"],
  },
  {
    id: "lista", name: "Vodicí lišta podél Y", max: "A3",
    model: ['nový díl "Lišta"', "kvádr 30 240 15", "díra 6.6 skrz v 15 20 v 15 120 v 15 220 zahloubení 11 6.8", "díra 6 skrz v 15 45 v 15 195", "materiál 1.2842"],
  },
  {
    id: "sloup", name: "Rozpěrka na výšku", max: "A4",
    model: ['nový díl "Rozpěrka"', "kvádr 30 30 150", "díra závit M10 hloubka 20 v 15 15", "srazit 1 hrany svislé", "materiál 1.0503"],
  },
  {
    id: "sestava", name: "Sestava: deska s čepem a pouzdrem", max: "A4", need: ["section"],
    model: [
      'nový díl "Deska S"', "kvádr 80 60 15", "díra 26 skrz v 40 30", "díra 9 skrz v 12 12 v 68 48", "materiál 1.0570", "výkres auto", 'výkres razítko číslo="S-01"',
      'nový díl "Pouzdro S"', "válec 26 25", "díra 16 skrz v 0 0", "materiál 1.2842", "výkres auto", 'výkres razítko číslo="S-02"',
      'nový díl "Čep S"', "válec 16 60", "válec 22 6 v 0 0 25", "materiál 1.0503", "výkres auto", 'výkres razítko číslo="S-03"',
      'nová sestava "Uložení"', 'vložit "Deska S" ukotvit', 'vložit "Pouzdro S" v 40 30 0', 'vložit "Čep S" v 40 30 0',
    ],
  },
  {
    id: "hridel-slozita", name: "Hřídel se třemi zápichy", max: "A3", need: ["detail"],
    model: ['nový díl "Hřídel složitá"', "skica XZ: čára 0 0 0 9 18 9 18 7.5 20 7.5 20 12.5 42 12.5 42 11.9 43.3 11.9 43.3 12.5 45 12.5 45 15 75 15 75 14 76.6 14 76.6 15 80 15 80 20 95 20 95 15 120 15 120 10 160 10 160 0 0 0", "rotovat 360 osa X", "materiál 1.7131", "srazit 1 hrany kruhové -X"],
  },
  {
    id: "zavity", name: "Deska se závity", max: "A4", need: ["section"],
    model: ['nový díl "Deska Z"', "kvádr 90 60 20", "díra závit M8 hloubka 16 hloubka-závitu 11 v 20 30", "díra závit M10 skrz v 45 30", "díra 6 skrz v 70 30 zahloubení 11 6", "srazit 1 hrany horní", "materiál 1.2343"],
  },
  {
    id: "cep-zavit", name: "Čep se závitem", max: "A4",
    model: ['nový díl "Čep Z"', "válec 12 40", "válec 20 10", "závit M12 délka 20 v 0 0 20", "srazit 1 hrany kruhové horní", "materiál 1.0503"],
  },
  {
    id: "spoj", name: "Sestava: šroubový spoj", max: "A4", need: ["section"],
    model: [
      'nový díl "Deska A"', "kvádr 60 60 20", "díra závit M8 hloubka 18 hloubka-závitu 14 v 30 30", "materiál 1.0570", "výkres auto", 'výkres razítko číslo="A"',
      'nový díl "Příložka"', "kvádr 60 60 10", "díra 9 skrz v 30 30 v 10 10", "materiál 1.0570", "výkres auto", 'výkres razítko číslo="B"',
      'nová sestava "Spoj"', 'vložit "Deska A" ukotvit', 'vložit "Příložka" v 0 0 20', "normálie ISO 4762 M8x20 v 30 30 30",
    ],
  },
  {
    id: "svarenec", name: "Svařenec", max: "A4",
    model: ['nový díl "Konzola"', "kvádr 100 60 10", "kvádr 10 60 70 v 0 0 10", "svar koutový a5 hrany E10", "materiál 1.0570"],
  },
  // Q26-01: šikmé díry (pomocný pohled, úhel osy, poloha vstupu) a stupňovitý vývrt přes celý díl
  { id: "sikma-dira", name: "Příložka se šikmou dírou", max: "A3", need: ["section"], model: ['nový díl "Příložka šikmá"', "kvádr 80 50 30 v 0 0 0", "díra průměr 6 hloubka 15 v 70 25 30 směr -1 0 -1", "díra průměr 8 skrz v 20 25 30", "materiál 1.0570"] },
  { id: "klin", name: "Klín s dírou kolmo na šikmou plochu", max: "A4", need: ["section"], model: ['nový díl "Klín"', "skica XZ: čára 0 0 80 0 80 20 40 45 0 45 0 0", "vysunout 30", "díra průměr 6 hloubka 12 v 60 -15 32,5 směr -0.53 0 -0.848", "materiál 1.0570"] },
  { id: "vyvrty", name: "Kotouč se stupňovitým vývrtem", max: "A4", need: ["section"], model: ['nový díl "Kotouč"', "skica XZ: čára 10 0 40 0 40 12 25 12 25 20 18 20 18 15 14 15 14 5 10 5 10 0", "rotovat 360 osa Z", "materiál 1.0570"] },
];
