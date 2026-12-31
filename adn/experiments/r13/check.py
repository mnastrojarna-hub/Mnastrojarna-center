import csv
def rows(n):
 return list(csv.DictReader(open(n+'.csv')))
assert len(rows('sweep'))==90 and len(rows('nodes'))==1088 and len(rows('wide'))==20
for r in rows('sweep'):
 if r['limit']=='4' and r['mode']=='0':assert abs(float(r['bpb'])-1.752707279)<1e-6
for r in rows('wide'):
 assert 0<float(r['combined'])<8
 if r['high']==r['low'] or r['high']=='0':print(*r.values())
