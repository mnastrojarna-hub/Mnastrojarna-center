from pathlib import Path
src=Path('bench.cpp').read_text().replace(' auto te=', ''' int level=atoi(argv[4]);
 struct Rec{U key;unsigned char byte;unsigned char spare[7];};
 vector<Rec> tab;
 if(level>=0){
  auto file="mem"+to_string(level)+".bin";
  tab.resize(filesystem::file_size(file)/sizeof(Rec));
  assert(ifstream(file,ios::binary).read((char*)tab.data(),tab.size()*sizeof(Rec)));
 }
 auto te=''').replace('    auto x=h.tips', '''    int correction=-1;
    if(level>=0){
     U u=U(c.id[0])<<56;
     for(int j=1;j<=7;j++)u|=U(r[t-j])<<(8*(j-1));
     auto it=lower_bound(tab.begin(),tab.end(),u,[](auto& a,U b){return a.key<b;});
     if(it!=tab.end()&&it->key==u)correction=it->byte;
    }
    auto x=h.tips''').replace('return z.prob(b,pick.prob(x,b,v[b]));','double p=z.prob(b,pick.prob(x,b,v[b]));return correction<0?p:.875*p+.125*(correction==b);').replace('right+=best==y;', 'if(correction>=0)check(correction);right+=best==y;').replace('     if(k){','''     if(correction>=0){
      if(u<.125)y=correction;else u=(u-.125)/.875;
     }
     if(k&&y<0){''').replace('<<LEAVES<<','<<level<<').replace('<<h.bytes(mask)+','<<tab.size()*sizeof(Rec)+h.bytes(mask)+')
Path('joint.cpp').write_text(src)
