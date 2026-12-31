#include "../r14/live.h"
int main(){
 auto tree=make_unique<Tree>();tree->load();
 auto mem=getfile(name("train",8));Core base(mem.data());
 vector<unsigned char> y(110000);assert(ifstream("labels.bin",ios::binary).read((char*)y.data(),110000));
 vector<U> v;v.reserve(53000000);ifstream f("articles.bin",ios::binary);
 long original=0;
 for(int i=0;i<110000;i++){
  int n,offset;f.read((char*)&n,4);f.read((char*)&offset,4);
  vector<unsigned char> text(n);assert(f.read((char*)text.data(),n));
  int s=0;Paths p;Context dummy;
  for(int t=1;t<n;t++){
   s=base.advance(s,text[t-1]);if(t<32)continue;
   int rel=t-offset-32;bool old=rel>=0&&rel<65;original+=old;
   if(t==32||rel%8==0){
    Row r;copy_n(text.begin()+t-32,32,r.begin());
    p.route(tree->model,describe(r,32,dummy,y[i]),1,1);
   }
   for(int j=0;j<2;j++)v.push_back((U(s)<<26)|(p.id[j]<<9)|(text[t]<<1)|old);
  }
 }
 assert(original==7150000);sort(v.begin(),v.end());
 cerr<<LEAVES<<" targets "<<v.size()/2<<endl;
 auto test=readset("test.bin",7000);
 for(int mode=0;mode<3;mode++){
  for(auto& row:tree->rules)row.clear();
  Vec prior;int last=-1;
  for(size_t i=0;i<v.size();){
   int state=v[i]>>26,node=(v[i]>>9)&131071;
   size_t end=i+1;while(end<v.size()&&(v[end]>>9)==(v[i]>>9))end++;
   if(end-i>=2){
    int n=0;for(size_t j=i;j<end;j++)n+=mode==2?1:(v[j]&1)*(mode+1);
    if(n>=4){
     if(last!=state){base.emit(state,prior);last=state;}
     int target=-1;double best=2,w=0;
     for(size_t j=i;j<end;){
      size_t r=j;int freq=0;
      while(r<end&&(v[r]>>1)==(v[j]>>1)){freq+=mode==2?1:(v[r]&1)*(mode+1);r++;}
      int b=(v[j]>>1)&255;double p=prior[b],q=double(freq)/n;
      double score=(q-p)*sqrt(n/(p*(1-p)+.01));
      if(freq>=3&&score>best){best=score;target=b;w=(q-p)/(1-p)*n/(n+24.);}
      j=r;
     }
     if(target>=0&&w>.005)tree->rules[node].push_back({unsigned(state),(unsigned char)target,(unsigned char)round(255*min(.65,w)),0});
    }
   }
   i=end;
  }
  long occupied=0,changes=0,all=0;
  for(int id=0;id<NODES;id++){
   auto n=tree->rules[id].size();all+=n;
   if(id>=HEADS){occupied+=n>0;changes+=n;}
  }
  if(mode==2){
   ofstream out("full"+to_string(LEAVES)+".dat",ios::binary);
   out.write((char*)&tree->model,sizeof(tree->model));
   for(auto&a:tree->rules){unsigned n=a.size();out.write((char*)&n,4);out.write((char*)a.data(),n*sizeof(Change));}
  }
  Hierarchy h(8,0,7);double plain=0,high=0,full=0;int correct=0,hits=0;
  ofstream pairs("score"+to_string(LEAVES)+"-"+to_string(mode)+".txt");
  for(auto&r:test){
   int s=0;Context c;Paths path;double rowLoss=0;
   for(int t=1;t<96;t++){
    s=h.m.advance(s,r[t-1]);if(t<32)continue;
    if(t%8==0){c.update(*h.router,r,t);path.route(tree->model,describe(r,t,c),2,2);}
    auto tips=h.tips(s,c,r,t,7);Choice pick(tips,7,3);int target=r[t];
    Vec p;h.m.emit(s,p);Extra top,z;top.add(*tree,path,s,path.upper);z.add(*tree,path,s,path.n);hits+=z.n>top.n;
    auto prob=[&](int b){return z.prob(b,pick.prob(tips,b,p[b]));};
    int best=max_element(p.begin(),p.end())-p.begin();double opt=prob(best);
    auto check=[&](int b){double q=prob(b);if(q>opt||(q==opt&&b<best)){best=b;opt=q;}};
    for(auto&a:tips)for(int j=0;j<a.n;j++)check(a.b[j]);
    for(int j=0;j<z.n;j++)check(z.b[j]);
    correct+=best==target;
    double q=pick.prob(tips,target,p[target]);plain-=log2(q);high-=log2(top.prob(target,q));rowLoss-=log2(prob(target));
   }
   full+=rowLoss;pairs<<setprecision(12)<<rowLoss/64<<"\n";
  }
  cout<<setprecision(12)<<HEADS<<","<<NODES-HEADS<<","<<mode<<","<<(mode==2?v.size()/2:original*(mode+1))<<","<<occupied<<","<<changes<<","<<all<<","<<sizeof(Centers)+NODES*4+all*sizeof(Change)<<","<<hits/448000.<<","<<plain/448000<<","<<high/448000<<","<<full/448000<<","<<correct/448000.<<endl;
 }
}
