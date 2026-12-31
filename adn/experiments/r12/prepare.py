from pathlib import Path
src=Path('../r11/data.py').read_text().replace('rows=[]','rows=[]; labels={}').replace('for _,a,b','for label,a,b').replace('rows.append(w)','rows.append(w);labels[w]=int(label)-1')
src += """
 if name=='train':
  rows=rows[:110000]
  for j in range(4):
   Path(f't{j}.bin').write_bytes(b''.join(w for w in rows if labels[w]==j))
   Path(f'r{j}.bin').write_bytes(b''.join(rows[j::4]))
  Path('labels.bin').write_bytes(bytes(labels[w] for w in rows))
 else:
  Path('topics.bin').write_bytes(bytes(labels[w] for w in rows))
  Path('all.bin').write_bytes(b''.join(rows))
"""
exec(compile(src,'data.py','exec'))
build=Path('../r11/build.cpp').read_text().replace('readset("train.bin",110000)','readset(argv[2],n)').replace('{0,1,2,4,8,16,32}','{1,2,4,8,16}')
Path('fit.cpp').write_text(build)
