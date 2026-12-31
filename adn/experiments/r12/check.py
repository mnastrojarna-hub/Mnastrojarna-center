import csv,math
data=list(csv.DictReader(open('sweep.csv')))
assert len(data)==5+5*(7+5*6+2)
assert all(0<float(r['bpb'])<8 and 0<float(r['hold_bpb'])<8 for r in data)
for r in data:
 if r['kind']=='t' and r['k'] in ('-1','4','5'):assert float(r['coverage'])==1
 if r['limit']=='4' and r['base']=='0':print(*r.values())
