from prepare import *
import csv,random
def oracle(q,b,events):
 # Independent imperative world simulator, named verb meanings supplied.
 held={};places={};logs={}
 for a,v,d in events:
  if v<4:
   places[a]=d
   for obj,owner in held.items():
    if owner==a:places[obj]=d
  else:
   held[d]=a if v<8 else None
   if a in places:places[d]=places[a]
  if q in places:
   path=logs.setdefault(q,[])
   if not path or path[-1]!=places[q]:path.append(places[q])
 path=logs.get(q,[])
 if b==-1:return path[-1] if path else -1
 for i in reversed(range(1,len(path))):
  if path[i]==b:return path[i-1]
 return -1
def key(r):return r[1],r[2],tuple(r[4])
train=[row for i in (1,2,3,11,12,13) for row in samples(i,'train')]
test=[row for i in (1,2,3,11,12,13) for row in samples(i,'test')]
known={key(r) for r in train}
pruned=[r for r in test if key(r) not in known]
save('novel',pruned)
rng=random.Random(1802)
with open('oracle.csv','w') as f:
 w=csv.writer(f);w.writerow(['set','n','correct'])
 for tag,d in [('test',test),('novel',pruned)]:
  w.writerow([tag,len(d),sum(oracle(q,b,e)==y for _,q,b,y,e in d)])
for length in [2,4,8,12,24]:
 rows=[]
 for _ in range(1500):
  perm=rng.sample(range(64),64)
  path=perm[:length+1]
  edges=[(a,rng.randrange(4),b) for a,b in zip(path,path[1:])]
  edges.extend((a,rng.randrange(4),rng.choice(perm)) for a in perm[length+1:length+17])
  rng.shuffle(edges)
  rows.append((1,path[0],-1,path[-1],edges))
 save('chain'+str(length),rows)
