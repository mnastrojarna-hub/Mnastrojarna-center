#include <algorithm>
#include <cstdint>
using namespace std;
struct Cell{uint16_t label,score;};
extern "C" void grow(Cell* table,int k,int* rows,int n,int* out,int* offsets){
 for(int i=0;i<n;++i,rows+=5){
 int votes[256],winner=255;
 if(out)fill_n(votes,256,0);
 for(int j=0;j<4;++j){
 int a=rows[j],b=rows[(j+1)%4];
 int leaf=offsets[a]+(b&(offsets[a+1]-offsets[a]-1));
 for(int depth=0;depth<2;++depth){
 Cell* p=table+k*(depth?offsets[65536]+(a>>7):leaf);
 if(!out){
 Cell* weak=p;
 for(int l=0;l<k;l++){
 if(p[l].score && p[l].label==rows[4]){weak=p+l;break;}
 if(p[l].score<weak->score)weak=p+l;
 }
 if(!weak->score)*weak={(uint16_t)rows[4],1};
 else if(weak->label==rows[4])weak->score=min(7,weak->score+1);
 else if(!--weak->score)*weak={(uint16_t)rows[4],1};
 }else if(p->score){
 for(int l=0;l<k;l++)if(p[l].score){
 int id=p[l].label;votes[id]+=p[l].score*(depth?1:8);
 if(votes[id]>votes[winner])winner=id;
 }
 break;
 }
 }
 }
 if(out)out[i]=winner;
 }
}
