import numpy as np,csv
a=np.loadtxt('byrow.csv',delimiter=',')
rng=np.random.default_rng(1321)
with open('pairs.csv','w') as f:
 w=csv.writer(f);w.writerow(['contrast','pct_gain','low','high','wins','losses'])
 for name,j,k in [('shared vs base',0,1),('2x2 vs shared',1,8),('2x2 vs sharp',2,8),('2x2 vs top only',11,8),('4x4 vs 2x2',8,14),('adaptive vs 2x2',8,20)]:
  x=a[:,j];y=a[:,k];samples=[]
  for _ in range(20):
   pick=rng.integers(len(x),size=(100,len(x)))
   samples.extend(100*(1-y[pick].mean(1)/x[pick].mean(1)))
  w.writerow([name,100*(1-y.mean()/x.mean()),*np.percentile(samples,[2.5,97.5]),(x>y).sum(),(x<y).sum()])
