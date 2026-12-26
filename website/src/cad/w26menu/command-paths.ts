/**
 * Vlna 26, AU26-06 (U-12): kde má každý textový příkaz svůj protějšek v klikacím menu.
 *
 * Řádek: `hlavy příkazu => cesta`. Hlavy bere inventář A18 z AGENT_COMMANDS (cad/w25a18/inventory.ts). Cesta je
 *   g:<id>              tlačítko / položka nabídky z výčtu TIP_MANIFEST (musí tam být),
 *   u:<soubor>#<text>   ovládací prvek v panelu nebo dialogu (text musí být ve zdroji components/cad/<soubor>),
 *   no:<důvod>          vědomá výjimka: příkaz v okně nemá co dělat – s důvodem,
 *   wait:<bod>          v menu zatím chybí a doplňuje ho jiný bod plánu (EXPECTED_ELSEWHERE).
 * Nový textový příkaz bez řádku tady shodí `command-paths.test.ts`.
 */
export const EXPECTED_ELSEWHERE: Record<string, string> = {
  "N19-20": "tisk uloženého 2D výkresu s varováním na prostor, formát a měřítko (stopa vykres)",
  "M26-01": "připojení agenta do živé relace a pozvánka v panelu Živě (stopa gui)",
};
/** příkazy, které nejsou v AGENT_COMMANDS (přepínače CLI) nebo mají v menu jen část – hlídané jinde */
export const CLI_ONLY_WAIT: [string, keyof typeof EXPECTED_ELSEWHERE][] = [
  ["2d tisk pdf", "N19-20"],
  ["mncad run --live", "M26-01"],
];

const TABLE = `
nový díl => g:newpart
nová sestava => g:menu:asm/na
název => u:manager.tsx#Název
kvádr => g:box
válec => g:cylinder
koule => g:sphere
kužel => g:cone
trubka => g:tube
pružina, pružina tlačná, pružina tažná, pružina zkrutná, pružina talířová => g:spring
pružina tabulka => u:springs/spring-wizard.tsx#Pružina – tabulka s výpočtem
pružina nápověda, kolo nápověda, soukolí nápověda, prvek nápověda => no: vysvětlení syntaxe textového příkazu; v okně je popis přímo ve formuláři a u ikony
závit => g:thread
skica => g:sketch
skica počátek => g:menu:sketch/pts
skica plocha => g:menu:sketch/face
skica rovina => g:menu:sketch/*
skica stav => no: textový výpis entit pro agenta; v okně je skica vidět a stav určení ukazuje lišta skicáře
skica import => g:imp
skica dokončit, skica zavřít => u:sketcher.tsx#Dokončit
skica export => g:dxf
obdélník => g:rect
obdélník body => g:rect3
kružnice => g:circle
kružnice body => g:circle3
mnohoúhelník => g:polygon
drážka => g:slot
drážka oblouk => g:slotArc
úsečka => g:line
čára => g:polyline
oblouk => g:arc
oblouk středem => g:arcCenter
oblouk tečně => g:arcTangent
spline => g:spline
bod => g:point
elipsa => g:ellipse
body => g:coords
vazba => g:con-coincident
kóta => g:dimension
entita => g:select
odsadit => g:offset
promítnout hrany => g:project
oříznout => g:trim
prodloužit => g:extend
zaoblit roh => g:sketch/fillet
srazit roh => g:sketch/chamfer
rozložit => g:explode
kopírovat => g:copy
měřítko => g:scale
měřit skica => g:sketch/measure
uchopení => g:snap-end
vysunout, vysuň => g:extrude
rotovat, rotuj => g:revolve
díra => g:hole
díra závit => u:props.tsx#Označení závitu díry
prvek => no: obecný zápis parametrů kteréhokoli prvku; v okně má každý prvek vlastní tlačítko a formulář
zaoblit, zaobli => g:fillet
zaoblit eliptické => g:filletConic
úkos => g:draft
srazit, sraz => g:chamfer
skořepina => g:shell
pole, pole kruhové => g:pattern
zrcadlit, zrcadli, zrcadlit plocha => g:mirror
otočit, posunout => g:transform
šablonovat => g:loft
tažení => g:sweep
text => g:text
těleso => u:props.tsx#Těleso, na kterém prvek pracuje
rozdělit => g:splitBodies
kopie => g:copyBody
sloučit => g:combine
rozříznout => g:split
plech => g:sheet.base
plech žebro => g:sheet.bead
plech křížový => g:sheet.crossbreak
svar koutový => g:weld.bead
svar tupý, svar žlábkový => g:weld.groove
svar děrový => g:weld.plug
svar bodový => g:weld.spot
svar tabulka => g:weld.weldTable
kolo čelní, kolo šikmé, kolo hřeben, kolo řetězové, kolo cykloidní, kolo hypoidní => g:gear.wizard
kolo tabulka => u:gear-tables-all.tsx#Tabulky všech kol
soukolí čelní, soukolí šnek, soukolí cyklodisk => g:gear.pair
nápověda, nápověda hledat => u:start-screen.tsx#Dokumentace a návod k obsluze
nápověda tahák => u:cad-app.tsx#Textové příkazy – pro AI agenty i rychlé zadání
normálie, katalog hledat => g:library
katalog kategorie => u:library-dialog.tsx#Kategorie
katalog oblíbené => u:library-dialog.tsx#Oblíbené
katalog nedávné => u:library-dialog.tsx#Nedávno použité
otevřít => g:open
vložit => g:ins
uložit => g:save
export, export step => g:export
export skript => g:menu:export/script
sdílet => u:cad-app.tsx#Sdílet odkazem…
sdílet úložiště => u:share-dialog.tsx#v šifrovaném úložišti
odkaz, odkaz kopírovat => u:share-dialog.tsx#Kopírovat odkaz
odkaz ověřit, výkres ověřit, zakázka ověřit, kontrola přesně, kontrola sestava => g:job.checks
exporty, výstupy => u:outputs-panel.tsx#Výstupy dokumentu
přepočítat vše => u:outputs-panel.tsx#Přepočítat vše
výkres, výkres nový => g:drw
výkresy dílů => u:asm-panel.tsx#Založit výkresy
výkres výkresy => g:drawing-ws/drawingSel
výkres zavřít => g:drawing-ws/close
výkres auto => u:w26-drawing-auto.tsx#Výkres auto
výkres připojit => u:w26-drawing-auto.tsx#Připojit výkresy dílů
výkres hodnocení => u:w26-drawing-auto.tsx#Ohodnotit list (0–100)
výkres náhled => u:drawing-workspace.tsx#Menší 3D náhled do volného místa
výkres skupina => u:drawing-workspace.tsx#Posun všech pohledů
výkres stav => no: textový výpis listu pro agenta (souřadnice, id); v okně je list vidět a kontroly mají panely
výkres list, výkres listy => g:drawing-ws/sheetAdd
výkres export => g:drawing-ws/pdf
kótovat => u:drawing-workspace.tsx#Přegenerovat kóty
kótovat funkční, funkční, funkční dohledat => u:drawing-smart-extra.tsx#Funkční rozměry (nikdy v závorce)
funkční profil => u:manager.tsx#Označit profil jako funkční
funkční zrušit => u:cad-app.tsx#Označit jako funkční
kótovat základní => u:drawing-workspace.tsx#Kóty
základna => u:cad-app.tsx#Označit jako základnu
výkres tolerance => u:drawing-views-panel.tsx#Tolerance kóty
výkres uložení => u:drawing-views-panel.tsx#Uložení (H7/g6)
výkres zóny => u:drawing-views-panel.tsx#Uložení, revize a zóny
výkres poznámka => g:drawing-ws/ann-note
výkres značka => g:drawing-ws/ann-roughness
výkres kóta => g:drawing-ws/ann-dim
výkres upravit, výkres smazat => u:drawing-workspace.tsx#Kóty a poznámky
výkres nepředepsané => u:drawing-title-panel.tsx#Nepředepsané tolerance
výkres razítko => u:drawing-title-panel.tsx#Šablona razítka
výkres hlavička => u:settings-dialog.tsx#Šablony hlavičky (logo, firma, druh razítka)
výkres hrany => u:drawing-workspace.tsx#Opracování hran
výkres drsnost => u:drawing-title-panel.tsx#Obecná drsnost
poznámka, úprava, poznámka zrušit, úprava zrušit => u:manager.tsx#Popisy ploch ({0})
výkres revize => u:drawing-workspace.tsx#+ Přidat revizi
výkres vydat => u:drawing-issue.tsx#Vydat list jako rev. {0}
výkres přepočítat => u:drawing-issue.tsx#Přepočítat výkres
výkres kontrola, výkres doplnit, výkres dokótovat, kontrola kót => u:dim-check-panel.tsx#Doplnit vše ({0})
předloha, předloha stav => u:reference-panel.tsx#Připojit předlohu…
předloha soupis, předloha výtah => u:reference-panel.tsx#1. Soupis z předlohy
předloha kontrolní => u:reference-panel.tsx#2. Kontrolní výkres
předloha protokol, předloha kontrola, porovnat předloha => u:reference-panel.tsx#3. Protokol 1 : 1
předloha pohled => u:w26pohyb/ref-pairs.tsx#Přiřadit")
předloha položka => u:reference-panel.tsx#Přidat položku
překreslit, vymodelovat podle => g:job.template
kóty zdroje => g:job.dims
výkres otočení => u:drawing-workspace.tsx#Otočení hlavního pohledu
výkres řez => g:drawing-ws/vt-stepped
výkres kusovník => u:drawing-positions-panel.tsx#Umístění kusovníku
výkres balónky => u:drawing-workspace.tsx#Pozice komponent – balónky (
výkres pozice, výkres vygenerované => u:drawing-positions-panel.tsx#Pozice a překryvy
výkres pružiny => u:drawing-workspace.tsx#Tabulka údajů pružiny
výkres skryté => u:drawing-workspace.tsx#Skryté hrany (čárkovaně)
výkres detail => g:drawing-ws/ann-detail
výkres model => u:drawing-workspace.tsx#Další modely na listu
výkres pohled => g:drawing-ws/vt-aux
výkres přerušení => g:drawing-ws/vt-break
měřit => g:tools/measure
měřit díry, měřit válce, měřit pomocné, měřit těleso => g:job.lists
smazat poslední, zpět, znovu => u:cad-app.tsx#Zpět
stav => no: textový souhrn modelu pro agenta; v okně totéž ukazuje strom, lišta dole a Hmotnost
zobraz => g:iso
zobraz pozadí => g:bg
zobraz myš => g:mouse
upravit => u:manager.tsx#Upravit parametry
potlačit => u:manager.tsx#Potlačit prvek
zapnout => u:manager.tsx#Zapnout prvek
smazat, smazat výběr => g:delete
přejmenovat => u:manager.tsx#Přejmenovat
přesunout => u:manager.tsx#Posunout výš
strom, strom vrátit => u:manager.tsx#Vrátit sem (posuvník nad prvek)
duplikovat => u:manager.tsx#Duplikovat
proměnná, proměnné, proměnná smazat, proměnná přejmenovat => u:manager.tsx#+ Přidat proměnnou
proměnná odvázat => u:manager.tsx#Zrušit vazbu
konfigurace, konfigurace aktivní, konfigurace smazat => u:manager.tsx#+ Nový stav z aktuálních hodnot
nastavení, nastavení výchozí => g:settings
nastavení export => u:settings-dialog.tsx#Export
nastavení import => u:settings-dialog.tsx#Import
nastavení zkratky, nastavení zkratka => u:settings-dialog.tsx#Klávesové zkratky
vyber, vyber nic => g:filter
filtr, filtr skryté => g:filter
řez, řez vyp => g:section
barva plochy => g:faceColor
podklad, podklad posun, podklad střed, podklad šířka, podklad natočení => g:underlay
podklad kalibrovat => u:sketch-underlay.tsx#Kalibrovat měřítko
podklad krytí => u:sketch-underlay.tsx#Krytí podkladu
podklad odebrat => u:sketch-underlay.tsx#Odebrat podklad
podklad převést => u:sketch-underlay.tsx#Převést čáry na entity skici
podklad strana => u:sketch-underlay.tsx#Stránka
akce => g:sheet.dxf
ukázka => g:ex
program => u:start-screen.tsx#Příručka PDF ke stažení
výplň => g:surf.fill
přechod => g:surf.blend
prodloužit plochu => g:surf.extendEdge
plocha => g:surf.cv
analýza návaznosti, analýza hřebenu, analýza skrýt => g:surf.analysis
analýza úkosů, analýza křivosti, analýza zebra, analýza vyp => u:mold-panel.tsx#Analýza ploch
analýza tloušťky => g:adv.wallThickness
dělicí rovina => u:mold-panel.tsx#Navrhnout dělicí rovinu
vyhazovače => u:mold-panel.tsx#Vyhazovače
chlazení => u:mold-panel.tsx#Chlazení
smrštění => u:mold-panel.tsx#Použít smrštění
kolize => g:clash
kolize seznam => u:clash-panel.tsx#Třídy kolizí
kolize pravidlo, kolize pravidla => u:clash-panel.tsx#Uložit pravidlo
kolize limit, kolize pokračovat => u:w26pohyb/clash-open.tsx#Pokračovat v kontrole
kolize export => u:w26pohyb/clash-open.tsx#Tabulka CSV
kolize tolerance => u:clash-panel.tsx#Tolerance dotyku [mm]
zakázka začít, zakázka stav, zakázka konec, zakázka deník, zadání, zadání doplnit => g:job.job
předat, předat blokováno, předat odblokovat => g:job.handover
přísně => u:w26menu/job-panel.tsx#Přísný režim
kontrola => g:adv.check
porovnat => g:compare
sestava => g:asm
sestava plochy => no: textový výpis čísel ploch pro agenta; v okně se plocha vybere kliknutím nebo v panelu komponenty
sestava vazba => g:m1
sestava vazby => u:asm-panel.tsx#Přepočítat vazby
sestava rozložit, sestava složit => g:exp
sestava komponenta => u:asm-panel.tsx#Natočení X / Y / Z [°]
sestava zobrazit => u:asm-panel.tsx#Zobrazit
sestava pružina, sestava pružiny => g:springBetween
sestava pole => u:asm-panel.tsx#Pole komponenty
sestava zrcadlit => u:asm-panel.tsx#Zrcadlit komponentu
sestava odvozený => g:derive
sestava svar, sestava svary => g:asmWeld
sestava šroub => u:asm-panel.tsx#Vložit šroub ISO 4762 do díry…
sestava podsestava => g:menu:sub/mk
sestava rozpustit => g:menu:sub/dis
sestava upravit => g:menu:sub/edit
sestava otevřít => g:menu:sub/open
druh nakupovaný => u:asm-supply.tsx#Druh v kusovníku
sestava obnovit => u:asm-panel.tsx#Obnovit z dílů
kusovník => g:bom
rám formy => g:mold
pohyb => g:motion
pohyb motor => u:motion-panel.tsx#Přidat motor
pohyb kinematika, pohyb dynamika => u:motion-dynamic-panel.tsx#Kvazistatika
pohyb skupina => u:w26pohyb/motion-group-field.tsx#Kolize jen ve skupině dílů
pohyb pokračovat => u:w26pohyb/clash-open.tsx#Pokračovat v neurčených úsecích
pohyb diagram => u:w26pohyb/motion-diagram.tsx#Uložit SVG
pohyb hmotnost => u:motion-dynamic-panel.tsx#Hmotnosti
pohyb proces => u:motion-process-panel.tsx#Přidat operaci
pohyb vůle => u:motion-clearance-panel.tsx#Sledovaná vůle
pohyb kolize => u:motion-panel.tsx#Kontrolovat kolize v pohybu (pomalejší)
pohyb panel => u:motion-dock.tsx#Plovoucí
pohyb zavřít => u:motion-player.tsx#Zavřít
pohyb graf => u:motion-panel.tsx#chartWant
pohyb export => u:motion-panel.tsx#Snímky PNG
pohyb přejít => u:motion-player.tsx#Časová osa
pohyb fáze => u:motion-phases-panel.tsx#Přidat fázi
pohyb detail => u:motion-panel.tsx#Detail po dílech (jinak tuhé skupiny)
pohyb stav => no: strojový výpis studie pro agenta; v okně totéž ukazuje panel Pohybová studie
pohyb pohled, pohyb pohledy => u:motion-player.tsx#Uložit pohled
pohyb video => u:motion-player.tsx#Nastavení videa
pohyb anotace => u:motion-player.tsx#Anotace polohy v okně a v exportu
záložky, záložka => u:cad-app.tsx#Nový díl v nové záložce
zavřít záložku => u:cad-app.tsx#Zavřít: {0}
2d, 2d nový => u:cad-app.tsx#Nový 2D výkres
2d čára => u:draft/draft-ribbon.ts#cmdItem("line"
2d hladina => u:draft/draft-panels.tsx#správce hladin
2d stav => no: textový výpis 2D výkresu pro agenta; v okně je výkres vidět a údaje jsou v panelech vpravo
nahlásit => u:cad-app.tsx#Nahlásit chybu nebo obtíž
`;

/** hlava příkazu → cesta */
export const COMMAND_PATHS: ReadonlyMap<string, string> = (() => {
  const m = new Map<string, string>();
  for (const line of TABLE.trim().split("\n")) {
    const i = line.indexOf(" => ");
    for (const h of line.slice(0, i).split(",")) {
      const k = h.trim();
      if (m.has(k)) throw new Error(`command-paths: ${k} dvakrát`);
      m.set(k, line.slice(i + 4).trim());
    }
  }
  return m;
})();
