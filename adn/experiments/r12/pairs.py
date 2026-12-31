from pathlib import Path
src=Path('update.cpp').read_text().replace('for(int rep=0;rep<3;rep++){','ofstream f("article.txt");for(int rep=0;rep<1;rep++){').replace('for(int i=begin;i<end;i++)for(double p:prob[i-begin])(i<7000?a:b)-=log2(p);','for(int i=begin;i<end;i++){double loss=0;for(double p:prob[i-begin])loss-=log2(p);f<<setprecision(12)<<loss/65<<endl;}')
Path('pairs.cpp').write_text(src)
import subprocess,numpy as np,csv
subprocess.run("g++ -std=c++17 -O3 -fno-strict-aliasing pairs.cpp -o pairs".split(),check=True)
def score(l,k):
 subprocess.run(['./pairs',str(l),str(k),'8','256','0'],check=True,stdout=subprocess.DEVNULL)
 return np.loadtxt('article.txt')
y=np.fromfile('topics.bin',dtype=np.uint8)
ref=score(4,-2)
rng=np.random.default_rng(1288)
with open('pairs.csv','w') as f:
 w=csv.writer(f);w.writerow('limit,k,topic,n,base,model,delta_pct,lo,hi'.split(','))
 for l,k in [(4,0),(4,2),(8,0)]:
  pred=score(l,k)
  for t,label in enumerate(['world','sport','business','tech','all','hold']):
   ix=np.where(y[:7000]==t)[0] if t<4 else (np.arange(7000) if t==4 else np.arange(7000,len(y)))
   samples=[]
   for _ in range(20):
    pick=rng.choice(ix,(100,len(ix)))
    samples.extend((pred[pick].mean(1)/ref[pick].mean(1)-1)*100)
   w.writerow([l,k,label,len(ix),ref[ix].mean(),pred[ix].mean(),100*(pred[ix].mean()/ref[ix].mean()-1),*np.percentile(samples,[2.5,97.5])])
