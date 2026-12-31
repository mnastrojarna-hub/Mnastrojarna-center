// R18-A: how much does the raster of r18/raster.cpp actually learn?
// Build inside a copy of adn/experiments/r18 after `python prepare.py`:  g++ -std=c++17 -O3 r18_switches.cpp -o switches && ./switches
// 1) for each of the 13 learned choices: which alternative values keep all 6 000 training and test answers correct
// 2) how many training stories per task type the search needs (same search, same seeds, fewer examples)
#define main r18_main
#include "raster.cpp"
#undef main
int main(){
 auto train=readset("train"),test=readset("test");
 Program p=learn(train,17,60,6);
 cout<<"part,choice,value,train_correct,test_correct\n";
 double perfect=1;
 for(int j=0;j<13;j++){
  int ok=0;
  for(int v=0;v<(j==12?3:5);v++){
   Program q=p;q[j]=v;int a=correct(q,train),b=correct(q,test);
   cout<<"switch,"<<j<<","<<v<<","<<a<<","<<b<<"\n";
   ok+=a==6000&&b==6000;
  }
  perfect*=ok;
 }
 cout<<"perfect_programs_if_independent,,,"<<perfect<<",of "<<pow(5.,12)*3<<"\n";
 for(int num:{1,2,3,5,10,20,60})for(int seed:{17,41,89}){
  // the published search picks the winner of six restarts on the whole training set; here it may only use what it sampled
  mt19937 gen(seed);Program best{};int high=-1;
  for(int run=0;run<6;run++){
   vector<Example> small;
   for(int t:tasks){
    vector<int> idx;for(int i=0;i<train.size();i++)if(train[i].t==t)idx.push_back(i);
    shuffle(idx.begin(),idx.end(),gen);
    for(int i=0;i<num;i++)small.push_back(train[idx[i]]);
   }
   Program q=learn(small,gen(),num,1);int s=correct(q,small);
   if(s>high){high=s;best=q;}
  }
  cout<<"few,"<<num<<","<<seed<<","<<6*num<<","<<correct(best,test)<<"\n";
 }
}
