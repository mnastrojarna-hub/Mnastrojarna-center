from pathlib import Path
src=Path('../r13/prepare.py').read_text()
exec(src)
import csv
with open('corpus.tsv','w') as f:
 for name,wanted in [('train','fresh.bin'),('test','all.bin')]:
  data=Path(wanted).read_bytes()
  # reproduce R11 sampling exactly by using the previously constructed record map
  assert len(data)%97==0
  if name=='train':
   orig=Path('../r11/data.py').read_text().replace('seen=set()','seen=set(); records={}').replace('rows.append(w)','rows.append(w);records[w]=(label,x)').replace('for _,a,b','for label,a,b').replace("Path(name+'.bin').write_bytes","len")
   ns={};exec(orig,ns);records=ns['records']
  for j in range(0,len(data),97):
   label,x=records[data[j:j+97]]
   f.write(str(int(label)-1)+'\t'+x.hex()+'\n')
