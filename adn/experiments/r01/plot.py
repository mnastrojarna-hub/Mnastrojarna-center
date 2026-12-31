from stats import mean_results
import matplotlib.pyplot as plt
plt.rcParams.update({"svg.fonttype":"none","svg.hashsalt":"adn","font.size":10})
a=mean_results("stable").query("D==8 and k==2 and board==32 and pct>0")
b=mean_results("control").query("kind=='adn' and k==2")
fig,axes=plt.subplots(1,2,figsize=(10,4),layout="constrained")
for ax,df,col,label in zip(axes,[a,b],["pct","D"],["Dočasné spoje (% počtu vah)","Dostupné směry (2 aktivní)"]):
    for d,c in [(32,"#b64926"),(48,"#007774")]:
        z=df[df.d==d].sort_values(col)
        ax.plot(z[col].astype(str),z.three*100,"o-",lw=2,color=c,label=f"šířka {d}")
        for i,v in enumerate(z.three*100):
            ax.text(i,v+2,f"{v:.1f}",ha="center",color=c)
    ax.set(ylim=(45,101),xlabel=label)
    ax.grid(axis="y",alpha=.22)
    ax.spines[["right","top"]].set_visible(False)
    ax.margins(x=.12)
axes[0].set_ylabel("Správně ve třetím kroku (%)")
axes[1].legend(loc="lower right",frameon=False)
fig.suptitle("Přenos na delší řetězec  ·  32 z 64 záznamů na nástěnce",weight="bold")
fig.savefig("results.svg",metadata={"Date":None})
