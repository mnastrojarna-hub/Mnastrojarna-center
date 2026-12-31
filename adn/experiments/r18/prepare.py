from pathlib import Path
import re
root=Path('data/tasks_1-20_v1-2/en')
entities='mary john sandra daniel apple milk football bathroom bedroom kitchen garden hallway office'.split()
verbs='journeyed moved travelled went got grabbed picked took discarded dropped left put'.split()
def samples(task,part):
 for line in next(root.glob(f'qa{task}_*_{part}.txt')).read_text().splitlines():
  n,s=line.lower().split(' ',1)
  if n=='1':events=[];last=[]
  tokens=re.findall('[a-z]+',s.split('\t')[0])
  ids=[entities.index(x) for x in tokens if x in entities]
  if '?' in s:
   ans=entities.index(s.split('\t')[1])
   yield task,ids[0],ids[1] if len(ids)>1 else -1,ans,events.copy()
  else:
   if len(ids)==1:ids=last+[ids[0]]
   last=ids[:-1]
   op=next(verbs.index(t) for t in tokens if t in verbs)
   for person in last: events.append((person,op,ids[-1]))
def save(name,rows):
 with open(name+'.txt','w') as f:
  for t,q,b,y,e in rows:
   print(t,q,b,y,len(e),*(v for row in e for v in row),file=f)
if __name__=='__main__':
 for part in ['train','test']:
  rows=[r for t in (1,2,3,11,12,13) for r in samples(t,part)]
  save(part,rows)
  print(part,len(rows),max(len(r[-1]) for r in rows))
