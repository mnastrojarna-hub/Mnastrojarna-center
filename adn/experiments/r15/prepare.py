from pathlib import Path
import struct
src=Path('../r11/data.py').read_text().replace('seen=set()','seen=set();whole={}').replace('rows.append(w)','rows.append(w);whole[w]=(i,x)')
exec(src)
with open('articles.bin','wb') as f:
 data=Path('train.bin').read_bytes()
 for j in range(0,len(data),97):
  start,x=whole[data[j:j+97]]
  f.write(struct.pack('<II',len(x),start)+x)
