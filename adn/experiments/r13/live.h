#include "wide.h"
struct Extra{
 double mass=0,w[20];int b[20],n=0;
 void add(Tree& tree,Paths& p,int state,int count,const vector<int>*include=nullptr){
  for(int j=0;j<count;j++){
   int id=p.id[j];if(include&&id>=64&&!include->at(id))continue;
   auto r=tree.find(id,state);if(!r)continue;
   w[n]=p.w[j]*r->weight/255.;mass+=w[n];b[n++]=r->byte;
  }
  if(mass>.85){for(int j=0;j<n;j++)w[j]*=.85/mass;mass=.85;}
 }
 double prob(int target,double base){
  double v=(1-mass)*base;
  for(int j=0;j<n;j++)if(b[j]==target)v+=w[j];
  return v;
 }
};
