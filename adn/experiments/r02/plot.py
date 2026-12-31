import pandas as pd
import matplotlib.pyplot as plt
plt.rcParams.update({"svg.fonttype":"none","svg.hashsalt":"adnr02","font.size":10})
a=pd.read_csv("plastic.csv").query('d==512')
b=pd.read_csv("adaptive.csv").query('start==50')
fig,axes=plt.subplots(2,1,figsize=(9,7.6),layout='constrained')
ax=axes[0]
for key,label,c in [('count','Opakované potvrzení','#007574'),('fire','Četnost aktivity','#b65023'),('frozen','Zmrazená propojení','#604995')]:
    p=a[a.policy==key].groupby("episode").total_acc.mean()*100
    ax.plot(p.index,p,label=label,color=c,lw=2.4)
ax.axvline(30,ls='--',c='#657584')
ax.text(29,60,'Výměna poloviny stálých vazeb',ha='right',fontsize=9)
ax.set(xlabel="Epizoda",ylabel="Správné výstupy (%)",ylim=(50,100),xlim=(0,59))
ax.set_title("Jak rychle síť obnoví přesnost po změně prostředí?",loc='left',weight='bold')
ax.legend(frameon=False,loc='lower right')
ax=axes[1]
for k,(policy,slots,label,c) in enumerate([('count',3,'3 dočasné','#6b7b99'),('count',5,'5 dočasných','#b65023'),('adaptive',8,'Adaptivní výběr','#007574')]):
    p=b[(b.policy==policy)&(b.slots==slots)].groupby('lifetime').total_acc.mean()*100
    bar=ax.bar([i+.24*(k-1) for i in range(3)],p,width=.225,color=c,label=label)
    ax.bar_label(bar,fmt='%.1f',padding=2)
ax.set_xticks(range(3),['2 vazby na 1 epizodu','4 vazby na 3 epizody','5 vazeb na 5 epizod'])
ax.set(ylabel="Správné výstupy (%)",ylim=(0,109))
ax.set_title("Proměnlivé vztahy  ·  posledních 10 epizod, 5 opakování",loc='left',weight='bold')
ax.legend(ncol=3,loc='lower center',bbox_to_anchor=(.5,-.23),frameon=False)
for ax in axes:
    ax.spines[['right','top']].set_visible(False)
    ax.set_axisbelow(True)
    ax.grid(axis='y',alpha=.18)
fig.savefig("results.svg",metadata={"Date":None})
