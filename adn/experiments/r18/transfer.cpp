#define main experiment
#include "raster.cpp"
#undef main
int main(){
 auto train=readset("train"),test=readset("test");
 cout<<"seed,person,object,train_size,heldout_questions,correct,program"<<endl;
 for(int person=0;person<4;person++)for(int obj=4;obj<=6;obj++){
  auto contains=[&](const Example& e){
    for(auto u:e.stream)if(u.a==person&&u.b==obj)return true;
    return false;
  };
  vector<Example> a,b;
  for(auto& e:train)if(!contains(e))a.push_back(e);
  for(auto& e:test)if(e.q==obj&&contains(e))b.push_back(e);
  for(int seed:{17,41,89}){
    auto p=learn(a,seed,60,6);
    cout<<seed<<","<<person<<","<<obj<<","<<a.size()<<","<<b.size()<<","<<correct(p,b)<<",";
    for(auto v:p)cout<<v;cout<<endl;
  }
 }
}
