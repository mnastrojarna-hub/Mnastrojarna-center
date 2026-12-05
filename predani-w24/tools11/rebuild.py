#!/usr/bin/env python3
"""Přestavba rejstříků nálezů vlny 24 po kolech 4–11 (a dalších ověřeních).

Rejstříky (středníkové CSV, formát, hlavička i pořadí řádků se zachovávají):
  website/testdata/qa4/REJSTRIK_NALEZU_TEXT_GUI.csv   (s BOM)
  website/testdata/qa3/REJSTRIK_VSECH_NALEZU_QA3.csv
  website/testdata/REJSTRIK_OSTATNI_NALEZY_W24.csv    (+ nové řádky kol 4–11 na konci)

Výchozí bod je stav rejstříků po kole 3 v revizi --base (git show), takže běh je opakovatelný.
Zdroje (adresář w24 ve scratchpadu): tvrzení stop (out4/out5/out6 *-claims.json), ověření kontrolorů
(out4/verify.json, out6/verify6.json), přehrání vstupů (out4/replay.json, out6/xv-result.json),
oponenti kola 4 (out4/opponent-1/2.json) a ruční doplňky tools11/manual.json.

Pravidla stavu:
  - „uzavřeno – opraveno / není chyba CADu / nereprodukováno“ jen když poslední tvrzení řádku potvrdil
    nezávislý kontrolor nebo přehrání (holds=true / splněno) a nic ho nepopřelo; u stop sloučených
    v integraci 3 (x, x2, x3a, x3b), které kontrola kola 4 neviděla, platí integrace s testy a e2e na
    sloučeném stavu, kterou přehrání domény x nepopřelo;
  - neověřené tvrzení → „opraveno – čeká na ověření“; „částečně“ → „otevřeno – částečně“;
    nepotvrzené bez další opravy → „otevřeno“;
  - pozdější kolo přepisuje dřívější (VER4-*, RPL-*, VER6-* navazují na původní řádek);
  - řádek „duplicita QA3-…“ převezme slabší ze svého stavu a stavu nálezu QA3; řádek s návazností
    (manual.json depends) nemůže být uzavřený, dokud není uzavřená návaznost.

Použití:
  python3 rebuild.py --repo <worktree> [--base REV] [--verify SOUBOR[:PREFIX]]... [--claims KOLO:STOPA:SOUBOR]...
                     [--gaps out.json] [--notes-data out.json] [--dry]
  Po závěrečném ověření stačí přidat --verify <soubor> (formát jako verify6.json:
  {"verify":[{"sha":…,"results":[{"track","id","holds","evidence"}],"regressions":[…]}]}); regrese
  z něj dostanou řádky <PREFIX>-<skupina>-<pořadí> (výchozí prefix REGX).
"""
import argparse, collections, csv, io, json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
S = os.path.dirname(HERE)  # …/scratchpad/w24

P_Q4 = 'website/testdata/qa4/REJSTRIK_NALEZU_TEXT_GUI.csv'
P_Q3 = 'website/testdata/qa3/REJSTRIK_VSECH_NALEZU_QA3.csv'
P_OT = 'website/testdata/REJSTRIK_OSTATNI_NALEZY_W24.csv'

# ---------------------------------------------------------------- zdroje (výchozí)
R4_TRACKS = ['vr', 'v', 'vp', 'ux', 'x', 'd2', 'm', 's', 'a', 'b', 'n', 'nq', 'a2',
             'x2', 'x3a', 'x3b', 'vr2', 'ux2']          # pozdější přepisují dřívější (x2/x3a/x3b → x, vr2 → vr, ux2 → ux)
R6_TRACKS = ['vk1', 'vk2', 'vd1', 'vd2', 'tc1', 'tc2', 'sa']
LATE = [('7', 'z7'), ('7', 'z8'), ('8', 'xa'), ('8', 'xb'), ('8', 'k9'), ('9', 'xc'), ('9', 'xd'),
        ('10', 'v10'), ('10', 's10'), ('11', 'k11'), ('11', 'xe')]
DEFAULT_CLAIMS = ([('4', t, f'out4/{t}-claims.json') for t in R4_TRACKS] +
                  [('5', 'live', 'out5/live-claims.json'), ('5', 'live2', 'out5/live2-claims.json')] +
                  [('6', t, f'out6/{t}-claims.json') for t in R6_TRACKS] +
                  [(k, t, f'out6/{t}-claims.json') for k, t in LATE])
WF_RESULTS = ['out4/wf-A.json', 'out4/wf-B.json', 'out4/wf-C.json', 'out4/x2.json', 'out4/x3.json', 'out4/rest.json']
DEFAULT_VERIFY = [('out4/verify.json', 'REG4', 'kontrola kola 4'), ('out6/verify6.json', None, 'kontrola kola 6')]
# přehrání: (soubor, popis, za kolem, stopy NEsloučené v době přehrání → přehrání se jich netýká)
REPLAYS = [('out4/replay.json', 'přehrání kola 4', '5', {'x', 'x2', 'x3a', 'x3b'}),
           ('out6/xv-result.json', 'přehrání domény x', '6', set())]
OPPONENTS = [('out4/opponent-1.json', 'R4O1', 'oponent výkresu kola 4'), ('out4/opponent-2.json', 'R4O2', 'oponent cest kola 4')]
TRACK_ALIAS = {'vr2': 'vr', 'ux2': 'ux', 'live2': 'live'}  # kontrolor ověřil sloučený stav pod původní stopou
INTEGRATED = {t: 'integrace 3 (47fffc9e)' for t in ('x', 'x2', 'x3a', 'x3b')}

CLOSED = ('uzavřeno – opraveno', 'uzavřeno – není chyba CADu', 'uzavřeno – nereprodukováno')
PEND, PART, OPEN = 'opraveno – čeká na ověření', 'otevřeno – částečně', 'otevřeno'
RANK = {OPEN: 0, PART: 1, PEND: 2, CLOSED[0]: 3, CLOSED[1]: 3, CLOSED[2]: 3}
LEGACY = {'opraveno – čeká na ověření v prohlížeči': PEND}


def norm_state(s):
    return LEGACY.get(s, s)


# ---------------------------------------------------------------- texty
SCRATCH = re.compile(r'''(?:/tmp/\S+|(?<![\w.])S/w24/\S+|(?<![\w./])w24/\S+|(?<![\w./])tmp[\w.-]*/\S+|(?<![\w./])out\d\w*/\S+|
    (?<![\w./])r\d+\w*/\S+|(?<![\w./])xc\d+/\S+|(?<![\w./])[so]/[\w.<>-]+|(?<![\w./])(?:dep|chain)/\S+|(?<![\w./])audit\d?/\S+|
    https?://\S+|\S*chatgpt\.com\S*|\S*scratchpad\S*|(?<![\w./])<T>/\S+|\#[A-Za-z0-9]{10}\b)''', re.X)


def clean(t, n=None):
    t = re.sub(r'\s+', ' ', str(t or '')).strip()
    t = SCRATCH.sub('', t)
    t = re.sub(r'\(\s*[,;]?\s*\)', '', t)
    t = re.sub(r'\s+([,;.)])', r'\1', t)
    t = re.sub(r'\s{2,}', ' ', t).strip(' ,;')
    if n and len(t) > n:
        t = t[:n - 1].rstrip(' ,;·') + '…'
    return t


def compose(*parts, n=260):
    """Spojí části dokladu; zkracuje první (nejdelší) část, aby se vešly přípony."""
    parts = [clean(p) for p in parts if p and clean(p)]
    if not parts:
        return ''
    tail = ' · '.join(parts[1:])
    room = n - (len(tail) + 3 if tail else 0)
    head = parts[0]
    if room < 40:
        return clean(' · '.join(parts), n)
    if len(head) > room:
        head = head[:room - 1].rstrip(' ,;·') + '…'
    return head + (' · ' + tail if tail else '')


# ---------------------------------------------------------------- načtení
def jload(rel):
    with open(os.path.join(S, rel), encoding='utf-8') as f:
        return json.load(f)


def items_of(d):
    if isinstance(d, list):
        return d
    it = d.get('items')
    if it is None:
        return [d]
    if isinstance(it, dict):
        return [dict(id=k, **v) for k, v in it.items()]
    return it


def git_csv(repo, base, rel):
    raw = subprocess.check_output(['git', '-C', repo, 'show', f'{base}:{rel}'])
    bom = raw.startswith(b'\xef\xbb\xbf')
    txt = raw.decode('utf-8-sig')
    return list(csv.reader(io.StringIO(txt, newline=''), delimiter=';')), bom


def write_csv(repo, rel, rows, bom):
    o = io.StringIO()
    csv.writer(o, delimiter=';', lineterminator='\r\n').writerows(rows)
    with open(os.path.join(repo, rel), 'wb') as f:
        f.write((('﻿' if bom else '') + o.getvalue()).encode('utf-8'))


# ---------------------------------------------------------------- model
class Row:
    def __init__(self, reg, rid, base_state, base_kolo, base_doklad, new=False):
        self.reg, self.id, self.new = reg, rid, new
        self.base_state, self.base_kolo, self.base_doklad = norm_state(base_state), base_kolo, base_doklad
        self.claim = None      # poslední tvrzení (dict)
        self.extra = []        # ověření přehráním vztažená k poslednímu tvrzení
        self.history = []      # (kolo, popis)
        self.finding = None    # popis nálezu (nové řádky bez tvrzení)
        self.manual = None
        self.dup = []          # QA3 nálezy, jichž je řádek duplicitou
        self.state = self.kolo = self.doklad = None
        self.why = ''


class Book:
    def __init__(self, manual):
        self.rows = {}         # (reg, id) -> Row
        self.order = {'q4': [], 'q3': [], 'ot': []}
        self.index = collections.defaultdict(list)  # klíč -> [(reg, id)]
        self.manual = manual
        self.newcount = 0

    def add(self, row, keys=()):
        k = (row.reg, row.id)
        self.rows[k] = row
        self.order[row.reg].append(row.id)
        for key in {row.id, *keys}:
            if k not in self.index[key]:
                self.index[key].append(k)

    @staticmethod
    def base_ids(i):
        out = [i]
        while True:
            m = re.match(r'^VER4-[a-z0-9]+-(.+)$', i) or re.match(r'^VER-(.+)$', i) or re.match(r'^RPL-(.+)$', i)
            if not m:
                break
            i = m.group(1)
            out.append(i)
        return out

    def resolve(self, iid, create_reg='ot', kolo='', track=''):
        if iid in self.manual.get('aliases', {}):
            out = []
            for a in self.manual['aliases'][iid]:
                out += self.resolve(a, create_reg, kolo, track)
            return out
        for b in self.base_ids(iid):
            if b in self.index:
                return list(self.index[b])
        # složené ID „A / B“ – jen když všechny části existují
        parts = [p.strip() for p in re.split(r'\s*/\s*', iid) if p.strip()]
        if len(parts) > 1 and all(p in self.index for p in parts):
            out = []
            for p in parts:
                out += self.index[p]
            return out
        if create_reg is None:
            return []
        r = Row('ot', iid, OPEN, '', '', new=True)
        self.add(r, self.base_ids(iid))
        self.newcount += 1
        return [('ot', iid)]


# ---------------------------------------------------------------- hlavní běh
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--repo', required=True)
    ap.add_argument('--base', default='HEAD', help='revize se stavem rejstříků po kole 3 (výchozí HEAD worktree)')
    ap.add_argument('--verify', action='append', default=[], help='další soubor ověření [:PREFIX regresí]')
    ap.add_argument('--claims', action='append', default=[], help='další tvrzení KOLO:STOPA:SOUBOR (cesta vůči w24)')
    ap.add_argument('--manual', default=os.path.join(HERE, 'manual.json'))
    ap.add_argument('--gaps', help='zapsat mezery (JSON)')
    ap.add_argument('--data', help='zapsat podklad poznámek (JSON)')
    ap.add_argument('--dry', action='store_true')
    a = ap.parse_args()
    manual = json.load(open(a.manual, encoding='utf-8'))
    warn = []

    q4, bom4 = git_csv(a.repo, a.base, P_Q4)
    q3, bom3 = git_csv(a.repo, a.base, P_Q3)
    ot, bomo = git_csv(a.repo, a.base, P_OT)
    H4, H3, HO = q4[0], q3[0], ot[0]
    i4 = {c: H4.index(c) for c in ('stav', 'kolo', 'doklad', 'zařazení')}
    i3 = {c: H3.index(c) for c in ('stav', 'kolo', 'doklad')}

    B = Book(manual)
    for r in q4[1:]:
        row = Row('q4', r[0], r[i4['stav']], r[i4['kolo']], r[i4['doklad']])
        z = r[i4['zařazení']]
        if 'duplicita' in z:
            row.dup = re.findall(r'QA3-[BU]\d+', z[z.index('duplicita'):])
        B.add(row)
    for r in q3[1:]:
        B.add(Row('q3', r[0], r[i3['stav']], r[i3['kolo']], r[i3['doklad']]))
    for r in ot[1:]:
        B.add(Row('ot', r[0], r[2], r[3], r[6]))

    # ---- tvrzení
    claims = []
    seen_track = set()
    for kolo, track, rel in DEFAULT_CLAIMS + [tuple(c.split(':', 2)) for c in a.claims]:
        d = jload(rel)
        for it in items_of(d):
            c = dict(it)
            c['track'], c['kolo'], c['src'] = track, kolo, rel
            c['ver'] = []
            claims.append(c)
        seen_track.add(track)
    # křížová kontrola kola 4: tvrzení = výsledky workflow
    wf = {}
    for rel in WF_RESULTS:
        for fx in jload(rel)['result']['fixes']:
            if fx:
                wf[fx['track']] = {i['id']: i['status'] for i in fx['items']}
    for c in claims:
        if c['kolo'] == '4' and c['track'] in wf and wf[c['track']].get(c['id']) != c['status']:
            warn.append(f"kolo 4 {c['track']} {c['id']}: claims={c['status']} wf={wf[c['track']].get(c['id'])}")

    # ---- ověření kontrolorů (vázaná na tvrzení stopa+id)
    ver_files = list(DEFAULT_VERIFY)
    for v in a.verify:
        p, _, pre = v.partition(':')
        ver_files.append((os.path.relpath(os.path.abspath(p), S) if os.path.isabs(p) else p, pre or 'REGX', 'kontrola ' + os.path.basename(p)))
    regressions = []   # (kolo, id, text, popis)
    vindex = collections.defaultdict(list)
    for rel, pre, label in ver_files:
        d = jload(rel)
        groups = d.get('verify') or []
        if isinstance(groups, dict):
            groups = [groups]
        names = manual.get('verify_regressions', {}).get(rel)
        for gi, g in enumerate(groups, 1):
            sha = str(g.get('sha', ''))[:8]
            for x in g.get('results', []):
                vindex[(x.get('track'), x['id'])].append((bool(x['holds']), f'{label} ({sha})', clean(x.get('evidence', ''))))
            for k, rg in enumerate(g.get('regressions', []) or [], 1):
                rid = names[gi - 1][k - 1] if names else f'{pre}-{gi}-{k}'
                regressions.append((rid, rg, f'{label} ({sha})'))
    used = set()
    for c in claims:
        for key in ((c['track'], c['id']), (TRACK_ALIAS.get(c['track']), c['id'])):
            if key in vindex:
                c['ver'] += vindex[key]
                used.add(key)
                break
    for key in vindex:
        if key not in used:
            warn.append(f'ověření bez tvrzení: {key}')

    # ---- časová osa
    def apply_claim(c):
        targets = B.resolve(c['id'], 'ot', c['kolo'], c['track'])
        for k in targets:
            row = B.rows[k]
            row.claim, row.extra = c, []
            row.history.append((c['kolo'], f"{c['id']} ({c['track']}): {c['status']}"))
            for hv in c['ver']:
                row.history.append(('-', f"{c['id']}: {'potvrzeno' if hv[0] else 'nepotvrzeno'} ({hv[1]})"))

    def finding(rid, text, kolo, label):
        targets = B.resolve(rid, 'ot', kolo)
        for k in targets:
            row = B.rows[k]
            if row.new and not row.finding:
                row.finding = (clean(text, 300), kolo, label)
            row.history.append((kolo, f'{rid}: nález ({label})'))

    def replay(rel, label, applies_skip):
        d = jload(rel)
        sha = str(d.get('sha', ''))[:8]
        for r in d['rows']:
            v = r['verdict']
            targets = B.resolve(r['id'], None)
            if not targets and v == 'nesplněno':
                targets = B.resolve('RPL-' + r['id'], 'ot')
                for k in targets:
                    B.rows[k].finding = (clean(r['evidence'], 300), '4', f'{label} ({sha})')
                    B.rows[k].history.append(('4', f"RPL-{r['id']}: nález ({label})"))
                continue
            for k in targets:
                row = B.rows[k]
                if row.claim is not None and row.claim['track'] in applies_skip:
                    continue
                if v in ('splněno', 'nesplněno'):
                    row.extra.append((v == 'splněno', f'{label} ({sha})', clean(r['evidence'])))
                    row.history.append(('-', f'{label}: {v}'))

    by_kolo = collections.defaultdict(list)
    for c in claims:
        by_kolo[c['kolo']].append(c)
    # kolo 4: tvrzení, nálezy kontrolorů / oponentů / přehrání, ruční řádky kola 4
    for c in by_kolo['4']:
        apply_claim(c)
    for c in by_kolo['5']:
        apply_claim(c)
    for rel, pre, label in OPPONENTS:
        d = jload(rel)
        for k, f in enumerate(d['findings'], 1):
            finding(f'{pre}-{k}', f"{f.get('rule', '')} ({f.get('severity', '')}) – očekáváno: {f.get('expected', '')}", '4', label)
    for rid, text, label in regressions:
        if rid in manual.get('aliases', {}):
            continue   # pokračování existujícího nálezu, ne nový řádek
        kol = '4' if rid.startswith('REG4') else ('6' if rid.startswith('VER6') else 'X')
        finding(rid, text, kol, label)
    replay(*REPLAYS[0][:2], REPLAYS[0][3])
    # kolo 6
    for c in by_kolo['6']:
        apply_claim(c)
    replay(*REPLAYS[1][:2], REPLAYS[1][3])
    # kola 7–11 a další
    for kol in sorted((k for k in by_kolo if k not in ('4', '5', '6')), key=lambda x: int(x) if x.isdigit() else 99):
        for c in by_kolo[kol]:
            apply_claim(c)
    # ruční řádky (bez tvrzení)
    for rid, m in manual.get('rows', {}).items():
        for k in B.resolve(rid, 'ot'):
            row = B.rows[k]
            if row.claim is None:
                row.manual = m
                row.history.append((m['kolo'], f"{rid}: {m['zdroj']}"))

    # ---- vyhodnocení
    def verdict(row):
        c = row.claim
        vs = list(c['ver']) + list(row.extra)
        if not vs and c['track'] in INTEGRATED and c['status'] == 'opraveno':
            vs = [(True, INTEGRATED[c['track']], 'celý vitest a e2e stopy na sloučeném stavu')]
        if any(h is False for h, _, _ in vs):
            return False, [x for x in vs if x[0] is False][-1]
        if any(h for h, _, _ in vs):
            own = [x for x in c['ver'] if x[0]]          # přednost má kontrolor tvrzení, pak přehrání
            return True, (own or [x for x in vs if x[0]])[-1]
        return None, None

    def state_of(row):
        c = row.claim
        if c is None:
            if row.manual:
                m = row.manual
                return m['stav'], m['kolo'], clean(m['doklad'], 260)
            if row.finding:
                txt, kol, lab = row.finding
                ok = [x for x in row.extra if x[0]]
                if ok and not any(x[0] is False for x in row.extra):
                    return CLOSED[0], kol, compose(f'bez tvrzení stopy, splněno při přehrání: {ok[-1][2]}', f'ověřeno: {ok[-1][1]}')
                return OPEN, kol, compose(f'nález: {txt}', f'zdroj {lab}; žádné tvrzení opravy')
            # beze změny proti kolu 3, jen případné přehrání
            st = row.base_state
            ok = [x for x in row.extra if x[0]]
            bad = [x for x in row.extra if x[0] is False]
            if st == PEND and ok and not bad:
                return CLOSED[0], row.base_kolo, compose(row.base_doklad, f'ověřeno: {ok[-1][1]}')
            return st, row.base_kolo, row.base_doklad
        h, v = verdict(row)
        s = c['status']
        pre = f"{c['id']} ({c['track']}): " if c['id'] != row.id else ''
        test = c.get('test') or ''
        if isinstance(test, list):
            test = '; '.join(map(str, test))
        if s in ('opraveno', 'není chyba', 'nereprodukováno'):
            if h is True:
                st = {'opraveno': CLOSED[0], 'není chyba': CLOSED[1], 'nereprodukováno': CLOSED[2]}[s]
                dk = compose(pre + clean(test), f'ověřeno: {v[1]}')
            elif h is False:
                st = OPEN
                dk = compose(f'{pre}nepotvrzeno – {v[2]}', v[1])
            else:
                st = PEND
                tag = '' if s == 'opraveno' else f'tvrzení „{s}“; '
                dk = compose(f"čeká na ověření – {tag}{pre}{clean(test)}", f"kolo {c['kolo']} ({c['track']})")
        elif s == 'částečně':
            st = PART
            dk = compose(f"{pre}částečně – zbývá: {clean(c.get('cause') or c.get('fix') or '')}",
                         f'ověřeno částečné: {v[1]}' if h else '')
        else:
            st, dk = OPEN, compose(f"{pre}{s}: {clean(c.get('cause') or '')}")
        return st, c['kolo'], dk

    for row in B.rows.values():
        row.state, row.kolo, row.doklad = state_of(row)
        row.state = norm_state(row.state)
        if len(row.doklad or '') > 260 or SCRATCH.search(row.doklad or ''):
            row.doklad = clean(row.doklad, 260)

    def weaken(row, other_state, why):
        new = PEND if other_state == PEND else PART
        if RANK[other_state] >= RANK[row.state] or RANK[new] >= RANK[row.state]:
            return False
        row.state = new
        row.doklad = compose(why, row.doklad)
        return True

    # návaznosti (opakovat do ustálení)
    deps = manual.get('depends', {})
    for _ in range(5):
        changed = False
        for rid, dl in deps.items():
            for k in B.index.get(rid, []):
                row = B.rows[k]
                for dep in dl:
                    for dk in B.index.get(dep, []):
                        drow = B.rows[dk]
                        if RANK[drow.state] < 3 and RANK[drow.state] < RANK[row.state]:
                            dc = drow.claim
                            info = f"{dep} ({dc['track']}, kolo {dc['kolo']}: {drow.state})" if dc else f'{dep} ({drow.state})'
                            if weaken(row, drow.state, f'zbývá návaznost {info}'):
                                row.why = f'závisí na {info}'
                                changed = True
        if not changed:
            break
    # duplicity QA3 v rejstříku TEXT/GUI
    for rid in B.order['q4']:
        row = B.rows[('q4', rid)]
        for q in row.dup:
            qr = B.rows.get(('q3', q))
            if qr is None:
                warn.append(f'{rid}: duplicita {q} není v rejstříku QA3')
                continue
            if RANK[qr.state] < 3 and RANK[qr.state] < RANK[row.state]:
                if weaken(row, qr.state, f'duplicita {q}: {qr.state}'):
                    row.why = f'duplicita {q} ({qr.state})'
            # opačný směr: duplicitní řádek TEXT/GUI je slabší (kontrolor ho znovu otevřel) → týž nález v QA3 nesmí zůstat uzavřený
            elif RANK[row.state] < 3 and RANK[row.state] < RANK[qr.state]:
                c = row.claim
                info = f"{rid} ({c['track']}, kolo {c['kolo']}: {row.state})" if c else f'{rid} ({row.state})'
                deny = [h[1] for h in row.history if 'nepotvrzeno (' in h[1]]
                if deny:
                    info += f"; {deny[-1].replace(': nepotvrzeno (', ' nepotvrdila ')[:-1]}"
                if weaken(qr, row.state, f'týž nález jako {info}'):
                    qr.why = f'duplicitní řádek {info}'
                    if c:
                        qr.kolo = c['kolo']

    # ---- zápis
    def put(rows, H, reg, idx, kolo_fmt):
        out = [rows[0]]
        for r in rows[1:]:
            row = B.rows[(reg, r[0])]
            r = list(r)
            changed = (row.claim is not None or row.manual or row.state != row.base_state or row.doklad != row.base_doklad)
            if changed:
                r[idx['stav']] = row.state
                r[idx['kolo']] = kolo_fmt(row) if row.claim is not None else row.kolo
                r[idx['doklad']] = row.doklad
            elif r[idx['stav']] != row.state:
                r[idx['stav']] = row.state
            out.append(r)
        return out

    out4 = put(q4, H4, 'q4', i4, lambda row: f"{row.claim['kolo']} ({row.claim['track']})")
    out3 = put(q3, H3, 'q3', i3, lambda row: row.claim['kolo'])
    # ostatní: existující řádky + nové
    outo = [HO]
    def finding_track(row):
        # řádek jen s nálezem (bez tvrzení opravy): stopa = kdo nález zapsal
        lab = row.finding[2] if row.finding else ''
        return 'přehrání' if lab.startswith('přehrání') else ('oponent' if lab.startswith('oponent') else ('kontrola' if lab else ''))
    def ot_cols(row, r=None):
        c = row.claim
        stopa = c['track'] if c else (row.manual['stopa'] if row.manual else (r[1] if r else finding_track(row)))
        if c:
            cause, fix = clean(c.get('cause'), 300), clean(c.get('fix'), 300)
            if not cause and row.finding:
                cause = row.finding[0]
        elif row.manual:
            cause, fix = clean(row.manual['příčina'], 300), clean(row.manual['oprava'], 300)
        elif row.finding:
            cause, fix = row.finding[0], ''
        else:
            cause, fix = (r[4], r[5]) if r else ('', '')
        return [row.id, stopa, row.state, row.kolo, cause, fix, row.doklad]
    for r in ot[1:]:
        row = B.rows[('ot', r[0])]
        if row.claim is not None or row.manual:
            outo.append(ot_cols(row, r))
        else:
            rr = list(r)
            rr[2] = row.state
            if row.doklad != row.base_doklad:
                rr[3], rr[6] = row.kolo, row.doklad
            outo.append(rr)
    for rid in B.order['ot']:
        row = B.rows[('ot', rid)]
        if row.new:
            outo.append(ot_cols(row))

    # ---- přehled a mezery
    REGN = {'q4': 'qa4/REJSTRIK_NALEZU_TEXT_GUI.csv', 'q3': 'qa3/REJSTRIK_VSECH_NALEZU_QA3.csv', 'ot': 'REJSTRIK_OSTATNI_NALEZY_W24.csv'}
    counts = {}
    for reg, rows in (('q4', out4), ('q3', out3), ('ot', outo)):
        si = rows[0].index('stav')
        counts[reg] = (len(rows) - 1, collections.Counter(r[si] for r in rows[1:]))
    gaps = []
    for reg, rows in (('q4', out4), ('q3', out3), ('ot', outo)):
        si = rows[0].index('stav')
        for r in rows[1:]:
            if r[si].startswith('uzav'):
                continue
            row = B.rows[(reg, r[0])]
            c = row.claim
            if row.why:
                why = row.why + ' – uzavře ji nezávislé ověření návaznosti'
            elif c is None and row.manual:
                why = row.manual.get('chybí') or row.manual['zdroj']
            elif c is None and row.finding:
                why = 'nález bez tvrzení opravy'
            elif c is None:
                why = f'bez nového zdroje po kole 3 ({row.base_kolo}); stav z rejstříku po kole 3'
            elif r[si] == PEND:
                why = f"čeká na nezávislé ověření tvrzení {c['id']} ({c['track']}, kolo {c['kolo']}); test: {clean(c.get('test'), 160)}"
            elif r[si] == PART:
                why = f"částečně ({c['track']}, kolo {c['kolo']}): {clean(c.get('cause') or c.get('fix'), 200)}"
            else:
                h, v = verdict(row)
                why = f"nepotvrzeno ({v[1]}): {clean(v[2], 200)}" if h is False else f"{c['status']} ({c['track']})"
            gaps.append({'register': REGN[reg], 'id': r[0], 'state': r[si], 'why': clean(why, 400)})

    for reg in ('q4', 'q3', 'ot'):
        n, cnt = counts[reg]
        print(REGN[reg], n, dict(cnt))
    print('nové řádky v ostatních:', B.newcount, '| mezery:', len(gaps))
    for w in warn:
        print('UPOZORNĚNÍ', w, file=sys.stderr)
    if not a.dry:
        write_csv(a.repo, P_Q4, out4, bom4)
        write_csv(a.repo, P_Q3, out3, bom3)
        write_csv(a.repo, P_OT, outo, bomo)
    if a.gaps:
        json.dump(gaps, open(a.gaps, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    if a.data:
        data = {'counts': {REGN[k]: {'rows': v[0], 'states': dict(v[1])} for k, v in counts.items()},
                'new_rows': B.newcount, 'warnings': warn,
                'history': {f'{k[0]}:{k[1]}': B.rows[k].history for k in B.rows if B.rows[k].history}}
        json.dump(data, open(a.data, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
