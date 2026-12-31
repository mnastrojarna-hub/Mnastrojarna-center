from pathlib import Path
src=Path('pyramid.h').read_text()
a=src.index('struct Layer')
b=src.index('struct Tip')
src=src[:a]+'''struct Layer{
 vector<unsigned> offsets,a;
 Rule tmp{};
 void load(string file){
  auto n=filesystem::file_size(file)/sizeof(Rule);
  ifstream f(file,ios::binary);
  a.reserve(n);
  Rule v;
  while(f.read((char*)&v,sizeof(v))){
   unsigned k=v.key>>7;
   while(offsets.size()<=k)offsets.push_back(a.size());
   a.push_back((v.key&127)|(unsigned(v.byte)<<8)|(unsigned(v.weight)<<16));
  }
  offsets.push_back(a.size());offsets.shrink_to_fit();
 }
 size_t bytes()const{return (a.capacity()+offsets.capacity())*4;}
 const Rule* find(unsigned key){
  unsigned k=key>>7;
  if(k+1>=offsets.size())return nullptr;
  for(unsigned i=offsets[k];i<offsets[k+1];i++){
   auto v=a[i];if((v&127)==(key&127)){
    tmp.byte=(v>>8)&255;tmp.weight=v>>16;return &tmp;
   }
  }
  return nullptr;
 }
};
'''+src[b:]
for j in ['0','1']:
 src=src.replace('layers['+j+'].a.size()*sizeof(Rule)','layers['+j+'].bytes()')
Path('fast.h').write_text(src)
src=Path('wide.h').read_text().replace('pyramid.h','fast.h').replace(' Centers model;', ' Centers model; vector<unsigned char> valid;').replace('   assert(f.read((char*)a.data(),n*sizeof(Change)));','''   assert(f.read((char*)a.data(),n*sizeof(Change)));
   for(auto r:a){if(valid.size()<=r.state)valid.resize(r.state+1);valid[r.state]=1;}
''').replace('  auto& v=rules[id];','  if(s>=valid.size()||!valid[s])return nullptr;auto& v=rules[id];')
Path('fw.h').write_text(src)
Path('fl.h').write_text(Path('live.h').read_text().replace('wide.h','fw.h'))
Path('fast.cpp').write_text(Path('speed.cpp').read_text().replace('live.h','fl.h').replace('filesystem::file_size("tree.dat")','filesystem::file_size("tree.dat")+tree->valid.capacity()'))
