import csv,statistics,math
def load(name):
 with open(name+'.csv') as f:return list(csv.DictReader(f))
a,b=load('bench'),load('github')
assert len(a)==len(b)==18
for u,v in zip(a,b):
 assert u['hash']==v['hash'] and abs(float(u['bpb'])-float(v['bpb']))<1e-6
def key(r):return tuple(r[x] for x in ('memory','mask','k','step'))
comp={key(r):r for r in load('compact')}
rep=load('repeat')
assert len(rep)==6
with open('summary.csv','w') as f:
 w=csv.writer(f);w.writerow('memory mask k step MB peak_MiB seconds bpb top1'.split())
 for r in reversed(rep):
  u=comp[key(r)]
  assert u['hash']==r['hash'] and u['bpb']==r['bpb']
  w.writerow([*key(r),float(u['bytes'])/1e6,max(int(u['rss_kib']),int(r['rss_kib']))/1024,statistics.mean([float(r['seconds']),float(u['seconds'])]),u['bpb'],u['top1']])
with open('scale.csv','w') as f:
 w=csv.writer(f);w.writerow('heads leaves nonempty rules bpb MB'.split())
 for k in (16,32,64,128):
  sub=load('nodes'+str(k))[k*4:]
  assert len(sub)==4*k*k
  z=next(r for r in a+load('xl') if int(r['size'])==k and r['k']=='2' and r['step']=='8')
  w.writerow([k*4,len(sub),sum(int(r['rules'])>0 for r in sub),sum(int(r['rules']) for r in sub),z['bpb'],int(z['bytes'])/1e6])
m=load('memory')
assert len(m)==160
assert len(load('stream'))==10 and len(load('long'))==12
for x in m:
 if x['stage']=='0':
  assert abs(float(x['all'])-[1.72522952,1.719426429][int(x['base'])])<1e-6
assert len(load('joint'))==12
print('OK')
