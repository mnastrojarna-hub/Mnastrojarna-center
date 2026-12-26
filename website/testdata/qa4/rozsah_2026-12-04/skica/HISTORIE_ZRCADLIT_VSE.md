# Zrcadlit prvky · Všechny dosavadní prvky

Dřívější zkouška na kopii QA-FULL-25 ZRCADLENI, U14. Vyberte Šablonování 1 ručně, použijte rovinu YZ s odsazením +30 mm. Revize b99947 vrátila 3 tělesa, 9 platných ploch, obálku 80 × 20 × 100 mm a V 12 566,4 mm³. Při stejném vstupu přepněte na Všechny dosavadní prvky. Očekává se zahrnutí alespoň ručně přijímaného loftu. Revize 0def97 odmítla operaci jako výběr bez prvků. Opětovný výslovný výběr loftu obnovil b99947. Původní nativní kopie uchovává tento funkční ruční výběr. Chybový mezistav zaznamenává deník.

### Původní deník

> ř. 318 · ## QA25 Zrcadlení 2026-12-01

> ř. 319 · GUIobnovaLOFTdoPočátkushodná r4dff3f. KopieprojektupřejmenovánaQA25. MirrorplochaF3čeloZ40vybránomyší,offset0keeptrue r067b5f20×20×80,V8377,6,4přesněplatné. Keepfalse r2aacf7H40,V4188,8,3přesněplatné,kuželobrácenýšpičkunahoru. Offset10keeptrue rbbbba0H100,2tělesa,V8377,6,6přesněplatné. Vybranéprvkybezcheckboxů r9d1863stálecelétělesoB18,uloženo. Zaškrtnutýloft r5eddd8stejný6platných. SamostatnétlačítkoZrcadlitprvkyprázdnéodmításprávně. Loftvybraný,YZ+30 rb99947 bbox80×20×100,V12566,4,3tělesa,9přesněplatné. Všechny r0def97 odmítábezprvkůU14. Vrácenexplicitníloft rb99947,uloženo.

Původní DENIK.md (příloha auditora mimo repo)

### Původní checklist

- **MIRROR-05 – Všechny dosavadní prvky**. Běžný scénář = ČÁSTEČNĚ UX U14 | UX poznámka = Vtomtofixturevýběrvšechvynecháloftizrcadlení; potřebaověřitnafixturezáklad+díra. | Důkaz = QA25; DENIK;QA3_ZRCADLENI_*

Původní CHECKLIST.csv (příloha auditora mimo repo)

### Výřez nativní úspěšné kontroly

QA3_ZRCADLENI_PLOCHOU_A_PRVKY.mncad · r·b99947 · SHA-256 768803fa2f5835f923d3c905663253136db72a1ab77dd774eaab5e3ee48d58a1

```json
[
  {
    "id": "f4m1big",
    "name": "Šablonování 1",
    "type": "loft",
    "sketchIds": [
      "v51ebbd"
    ]
  },
  {
    "id": "lkum92h",
    "name": "Zrcadlit prvky 1",
    "type": "ext",
    "ext": "adv.mirrorFeatures",
    "data": {
      "features": [
        "f4m1big"
      ],
      "all": false,
      "plane": "YZ",
      "offset": 30
    }
  }
]
```

Tato reprodukce se vztahuje na sestavu prvků s loftem a předchozím zrcadlením.
