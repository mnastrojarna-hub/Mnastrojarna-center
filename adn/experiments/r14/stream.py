from pathlib import Path
src=Path('long.cpp').read_text()
a=src.index(' ofstream g')
b=src.index('  double loss',a)
src=src[:a]+''' auto original=docs;
 ofstream g("stream.csv");g<<"grouped,n,history,base,shared,high,full,copy_hit,limited_copy\\n";
 for(int cutoff:{0,1}){
  docs.clear();Text prev[4];int seen[4]{};
  for(unsigned i=9948;i<original.size();i++){
   int id=cutoff?labels[i]:0;
   auto& buf=prev[id];auto& r=original[i];
   if(buf.size()>=8192&&seen[labels[i]]<128&&i>10400){
    Text x(buf.end()-8192,buf.end());x.insert(x.end(),r.begin(),r.end());docs.push_back(x);seen[labels[i]]++;
   }
   buf.insert(buf.end(),r.begin(),r.end());buf.push_back(10);
  }
  for(int history:{32,256,512,2048,8192}){
''' +src[b:]
src=src.replace('double loss[4]{}','double limited=0,loss[4]{}').replace('lost','lost').replace('loss[0]-=', '''if(idx>=0&&idx<pos-128)x[2]=Tip{};
     limited-=log2(full.prob(y,Choice(x,7,3).prob(x,y,v[y])));
     loss[0]-=''').replace('<<hits/(n*32.)<<endl;', '<<hits/(n*32.)<<","<<limited/(n*32.)<<endl;')
Path('stream.cpp').write_text(src+'}\n')
