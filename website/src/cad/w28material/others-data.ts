/** NM28-04 a 05: plasty, spékané materiály, slinuté karbidy a keramika. Všechny hodnoty plastů, karbidů a keramiky jsou typické (výrobci), u ISO 5755 podle normy. */
/**
 * značka | další názvy (čárkou) | hustota g/cm³ | nasákavost % | mez kluzu MPa | tažnost % | modul E MPa | Shore D |
 * trvalá teplota od | do °C | krátce do °C | tavení °C | tření po oceli za sucha | zdroj
 */
export const PLASTIC_CSV = `
POM-C|POM copolymer, acetal copolymer, POM kopolymer|1.41|0.2|67|30|2800|81|-50|100|140|165-166|0.32|pr pa pe pw
POM-H|POM homopolymer, acetal homopolymer, POM homopolymer, Delrin|1.42-1.43|0.2|75|30|3200-3400|83|-50|90|150|175-182|0.34|pr pa pe pw
POM-C GF25|POM GF25|1.58-1.59|0.2|51-65|3-12|4200-4500|85||||||pr pa
PA6|PA 6, polyamid 6, nylon 6, silon|1.14|3|80|>50|3200|82|-40|85|160|||pr pa pt
PA66|PA 66, PA 6.6, polyamid 66, nylon 66|1.14-1.15|2.8|85|>50|3300|83|-30|95|170|||pr pa pt
PA6 G|PA 6 G, PA6-G, PA 6 C, litý polyamid, Gusspolyamid, cast nylon|1.15|2.5|75|45|3400|83|-40|110|170|||pr pa
PA6 G OIL|PA 6 G olej, PA6 G LO|1.14|2|70|50|3300|82||||||pr
PA6 GF30|PA 6 GF30|1.35|2|85|5|4500|86|-30|110||||pr
PA66 GF30|PA 66 GF30, PA 6.6 GF30|1.32|1.7|85-100|5|4500-5000|86|-20|120||||pr pa
PA66 CF20|PA 66 CF20, PA 6.6 CF20|1.23||104|13|5100|||||||pa
PA12|PA 12, polyamid 12|1.02|0.8|50|200|1800|78||||||pr pa
PE-HD|PE HD, HDPE, PE 300, PEHD|0.95-0.96|0.01|22-25|>50|800-1000|62-64|-50|80||||pt pr pa
PE 500|PE-HMW, PE HMW, PE-HMW 500|0.95-0.96|0.01|26-27|>50|1100-1200|65-67|-100|80|||0.10-0.15|pt pr pa
PE 1000|PE-UHMW, UHMWPE, UHMW-PE, PE UHMW|0.93|0.01|17-20|>50|680-700|61-65|-200|80||133-135|0.10-0.15|pt pa
PE-UHMW zelený|S green, S grün, S-green, zelený kluzný PE, PE 1000 zelený, PE-UHMW green|0.94-0.96|0.01|>20|>50|>700|>65|-200|80|||0.20|pr pm
PE-UHMW regenerát|PE 1000 R, PE-UHMW regenerat, PE 1000 regenerát|0.94||||||||||0.10-0.16|pa
PP|PP-H, polypropylen, polypropylene|0.91-0.92|0.01|32-33|>50|1300|72|0|100||||pt pa
PVC-U|PVC, tvrdé PVC, PVC hart|1.40-1.44|0.2|55-58|>15|3000-3300|82|-15|60||||pt pa
PVC-C|CPVC|1.64|0.2|60|15|3000||-15|90||||pt
PTFE|teflon|2.15-2.20||20|>200|750|54|-200|250|||0.06-0.08|pt pa
PET|PET-C, PETP|1.38-1.39|0.25-0.30|85|15|3000|84|-20|115|180|||pt pr pa
PC|polykarbonát, polycarbonate|1.20|0.15-0.20|65|80|2300|82|-40|115||||pt pr
PC GF20|PC+20%GF|1.35|0.1|100|3.5|5500||-30|130||||pt
PMMA|plexisklo, PMMA-XT, acrylic, akrylát|1.19|0.3|70-75|4-5|3200-3300||-20|70||||pt
ABS||1.06-1.07|0.4|44-45|>15|2400|78|-40|80||||pt pa
PVDF||1.78|0.04|55|>30|2100-2200|77|-50|120||||pt pr pa
PSU|polysulfon|1.24|0.20-0.25|80|15|2600|85|-50|160||||pt pr pa
PEI|polyetherimid|1.27-1.28|0.25|105-110|12-60|2900-3200|86|-50|170||||pt pa pe
PPS||1.34|0.2|75|3|3300||-100|220||||pt
PPS GF40||1.63-1.65||83-90|2-3|6500|92||230|260|280||pa pe
PEEK||1.31-1.32|0.18|100-116|15-25|3900-4200|88|-60|250|300|341||pt pa pe
PEEK GF30||1.51-1.53||80-105|3-5|6000-6400|89||250|300|341||pa pe
PEEK CF30||1.38-1.40||120-122|7|6500-6800|91||250|300|341||pa pe`;

/** samomazná ložiska ISO 5755: značka | skupina (b bronz, f železo) | otevřená pórovitost % | pevnost v radiálním tlaku K min. MPa | K max. | hustota g/cm³ */
export const BEARING_CSV = `
C-T10-K110|b|27|110||6.1
C-T10-K140|b|22|140||6.6
C-T10-K180|b|15|180||7.0
C-T10G-K90|b|27|90||5.9
C-T10G-K110|b|25|110||6.0
C-T10G-K120|b|22|120||6.4
C-T10G-K170|b|19|170||6.5
C-T10G-K160|b|17|160||6.8
C-T10G-K115|b|11|115||6.8
F-00-K170|f|22|170||5.8
F-00-K220|f|17|220||6.2
F-00C2-K200|f|22|200||5.8
F-00C2-K250|f|17|250||6.2
F-03C22-K150|f|18|150||6.4
F-03C22G-K150|f|18|150||6.4
F-03C22G-K200|f|18|200||6.4
F-03C25T-K120|f|17|120|250|6.4
F-03C36T-K90|f|24|90|265|5.8
F-03C36T-K120|f|19|120|345|6.2
F-03C45T-K70|f|24|70|245|5.6
F-03C45T-K100|f|19|100|310|6.0
F-03G3-K70|f|20|70|175|5.6
F-03G3-K80|f|13|80|210|6.0`;

/** slinuté konstrukční díly ISO 5755: značka | Rp0,2 min. (H = zušlechtěno: Rm min.) | HV (5 nebo 10) | hustota | typické Rm | typické Rp0,2 | tažnost % | E GPa */
export const PMSTRUCT_CSV = `
F-00-100|100|62|6.7|170|120|3|120
F-00-120|120|75|7.0|210|150|4|140
F-00-140|140|85|7.3|260|170|7|160
F-05-140|140|90|6.6|220|160|1|115
F-05-170|170|120|7.0|275|200|2|140
F-05-340H|340|280|6.6|410|||115
F-05-480H|480|300|7.0|550|||140
F-08-210|210|120|6.6|290|240|1|115
F-08-240|240|140|7.0|390|260|1|140
F-08-450H|450|320|6.6|520|||
F-08-550H|550|360|7.0|620|||
F-00C2-140|140|70|6.6|210|180|2|115
F-00C2-175|175|90|7.0|235|205|3|140
F-05C2-270|270|115|6.6|325|300||115
F-05C2-300|300|150|7.0|390|330|1|140
F-05C2-500H|500|310|6.6|580|||
F-05C2-620H|620|390|7.0|690|||
F-08C2-350|350|140|6.6|390|360||
F-08C2-390|390|165|7.0|480|420||
F-08C2-500H|500|360|6.6|570|||
F-08C2-620H|620|430|7.0|690|||`;

/** slinuté karbidy: podíl pojiva % | hustota | HV30 | HRA */
export const CARBIDE_CSV = `
6|14.8|1350|90.0
10|14.5|1050|86.7
15|14.0|900|85.0
20|13.5|800|83.5
25|13.0|670|82.5
30|12.7|580|81.5`;

/** keramika: značka | názvy | hustota | pevnost v ohybu MPa | pevnost v tlaku MPa | E GPa | tvrdost HV | nejvyšší teplota °C | zdroj */
export const CERAMIC_CSV = `
Al2O3 99,7 %|korund, alumina, oxid hlinitý, Al2O3|3.90|350|3500|380|1760|1950|ky
Al2O3 95 %|alumina 95|3.50-3.90|280-400||220-350|1200-2000|1400-1500|ce
Al2O3 86 %|alumina 86|3.40-3.80|230-400||220-340|1200-1500|1400-1500|ce
ZTA|FZT, Al2O3-ZrO2|4.00-4.10|400-480|3000|360-380|1600-1880|1500-1700|ky ce
Mg-PSZ|ZrO2-MgO, FZM, zirkonia MgO|5.50-5.70|500|2000|185-200|1200-2000|900|ky ce
Y-TZP|ZrO2-Y2O3, zirkonia, oxid zirkoničitý, zirconia|6.00|1000|2200|200|1200-2000|1000-1200|ky ce
Si3N4|nitrid křemíku, silicon nitride, SSN|3.20-3.30|700-1000||290-330|1400-1600|1300|ce`;
