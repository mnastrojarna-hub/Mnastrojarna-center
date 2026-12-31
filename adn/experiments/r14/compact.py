from pathlib import Path
src=Path('memory.cpp').read_text().replace('for(int n:{4,5,6,7})for(int local:{0,1})','for(int n:{7})for(int local:{0})').replace('&&local&&b==0','&&!local&&b==0').replace('"mem"+','"global"+').replace('"memory.csv"','"control.csv"')
Path('train_global.cpp').write_text(src)
s=Path('joint.cpp').read_text()
a=s.index(' vector<Rec> tab;')
b=s.index(' auto te=',a)
s=s[:a]+''' vector<U> tab;
 U mask56=(1ULL<<56)-1;
 auto index=[&](U u){return ((u*11400714819323198485ull)>>32)&(tab.size()-1);};
 if(level>=0){
  auto file="global"+to_string(level)+".bin";
  unsigned n=filesystem::file_size(file)/sizeof(Rec),cap=1;
  while(cap<n*1.6)cap*=2;
  tab.resize(cap);
  Rec a;ifstream f(file,ios::binary);
  while(f.read((char*)&a,sizeof(a))){
   assert(a.key>0&&a.key<=mask56);
   auto j=index(a.key);while(tab[j])j=(j+1)&(cap-1);
   tab[j]=a.key|(U(a.byte)<<56);
  }
 }
'''+s[b:]
a=s.index('     U u=U(c.id[0])')
b=s.index('    auto x=h.tips',a)
s=s[:a]+'''     U key=0;for(int j=7;j;j--)key=(key<<8)|r[t-j];
     auto j=index(key);
     while(tab[j]){
       if((tab[j]&mask56)==key){correction=tab[j]>>56;break;}
       j=(j+1)&(tab.size()-1);
     }
    }
'''+s[b:]
s=s.replace('tab.size()*sizeof(Rec)','tab.size()*sizeof(U)')
Path('lookup.cpp').write_text(s)
