#include "../r12/common.h"
using Core=Engine<true>;
int style(const Row&r,int t){
 // Two or more digits, headline style, marked punctuation or plain text.
 int digits=0,caps=0,marks=0;
 for(int i=max(0,t-24);i<t;i++){
  digits+=isdigit(r[i])!=0;caps+=isupper(r[i])!=0;
  marks+=ispunct(r[i])!=0;
 }
 return digits>=2?0:caps>=4?1:marks>=3?2:3;
}
struct Rule{unsigned key;unsigned char byte,weight;unsigned short count;};
string path(int l,int mode,int z){return "res"+to_string(l)+"-"+to_string(mode)+"-"+to_string(z)+".bin";}
