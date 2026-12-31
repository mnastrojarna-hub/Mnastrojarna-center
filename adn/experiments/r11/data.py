import hashlib,sys,csv,random
from pathlib import Path
rng=random.Random(1100)
seen=set()
for name,sha in [('train','76a0a2d2f92b286371fe4d4044640910a04a803fdd2538e0f3f29a5c6f6b672e'),('test','521465c2428ed7f02f8d6db6ffdd4b5447c1c701962353eb2c40d548c3c85699')]:
 p=Path(sys.argv[1])/(name+'.csv')
 assert hashlib.sha256(p.read_bytes()).hexdigest()==sha
 rows=[]
 with p.open(encoding='utf8') as f:
  for _,a,b in csv.reader(f):
   x=(a+' '+b).encode()
   i=rng.randrange(len(x)-96)
   w=x[i:i+97]
   if x in seen or w in seen:continue
   seen.update([x,w])
   rows.append(w)
 rng.shuffle(rows)
 print(name,len(rows))
 assert len(rows)>=(110000 if name=='train' else 7000)
 Path(name+'.bin').write_bytes(b''.join(rows[:110000 if name=='train' else 7000]))
