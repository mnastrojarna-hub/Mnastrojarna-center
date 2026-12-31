import csv
def rows(n):
 return list(csv.DictReader(open(n+'.csv')))
g=rows('gen')
assert len(g)==8
for i in [2,6]:
 assert g[i]['hash']==g[i+1]['hash']
for r in rows('pressure'):
 assert r['hash']==next(a['hash'] for a in g if all(a[k]==r[k] for k in ('limit','step','slot')))
for p in rows('pairs'):
 if p['topic']!='all':continue
 r=next(a for a in rows('update') if a['limit']==p['limit'] and a['k']==p['k'] and a['step']=='8')
 assert abs(float(p['model'])-float(r['bpb']))<1e-6
for r in rows('update'):
 if r['slot']=='1':assert r['bpb']==next(a['bpb'] for a in rows('update') if a['slot']=='0' and all(a[k]==r[k] for k in ('limit','step','k')))
print('OK')
