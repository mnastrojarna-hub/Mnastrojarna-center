from pathlib import Path
src=Path('../r13/pyramid.h').read_text().replace('"delta.h"','"../r13/delta.h"')
a=src.index('struct Layer')
b=src.index('struct Tip')
src=src[:a]+'''struct Layer{
 vector<unsigned> offsets,bits;
 vector<unsigned short> data;
 Rule tmp{};
 void load(string file){
  ifstream f(file,ios::binary);
  data.reserve(filesystem::file_size(file)/8);
  Rule v;
  while(f.read((char*)&v,sizeof(v))){
   while(bits.size()<=v.key/32){bits.push_back(0);offsets.push_back(data.size());}
   bits[v.key/32]|=1u<<(v.key%32);
   data.push_back(v.byte+(v.weight<<8));
  }
  bits.shrink_to_fit();offsets.shrink_to_fit();
 }
 size_t bytes()const{return 8*bits.capacity()+2*data.capacity();}
 const Rule* find(unsigned key){
  unsigned i=key/32,b=1u<<(key%32);
  if(i>=bits.size()||!(bits[i]&b))return nullptr;
  unsigned short q=data[offsets[i]+__builtin_popcount(bits[i]&(b-1))];
  tmp.byte=q&255;tmp.weight=q>>8;return &tmp;
 }
};
'''+src[b:]
for j in ['0','1']:
 src=src.replace('layers['+j+'].a.size()*sizeof(Rule)','layers['+j+'].bytes()')
src=src.replace('Path','Path').replace('  if(mask&1){\n   if(t%8==0)c.update(*router,r,t);','  if(mask&1){')
src=src.replace('if(mask&2){\n   auto','if((mask&2)&&unsigned(s/8)<layers[1].bits.size()&&(layers[1].bits[s/8]&(15u<<((s%8)*4)))){\n   auto')
Path('indexed.h').write_text(src)
src=Path('wide.h').read_text().replace('../r13/pyramid.h','indexed.h').replace('ifstream f("tree.dat",ios::binary)','ifstream f("tree"+to_string(LEAVES)+".dat",ios::binary)')
Path('hier.h').write_text(src)
Path('live.h').write_text(Path('../r13/live.h').read_text().replace('wide.h','hier.h'))
