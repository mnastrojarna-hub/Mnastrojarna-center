import csv
rows=list(csv.DictReader(open('runs.csv')))
assert len(rows)==14
for i,r in enumerate(rows):
 assert (int(r['limit']),int(r['fast']))==([0,1,2,4,8,16,32][i//2],i%2)
 assert float(r['bpb'])>0 and 0<float(r['top1'])<1
 if i%2:assert r['bpb']==rows[i-1]['bpb']
 if i in (2,3):
  for key in ('hash','bpb','top1'):assert r[key]==rows[i-2][key]
