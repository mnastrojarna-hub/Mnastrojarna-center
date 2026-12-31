from pathlib import Path
src=Path('store.h').read_text().replace('last=j;loads++','if(cold)assert(!posix_fadvise(fd[j],0,0,POSIX_FADV_DONTNEED));last=j;loads++')
src='bool cold=false;\n'+src
src+=Path('gen.cpp').read_text().split('\n',1)[1].replace('bool base=step==0;', 'cold=stoi(argv[5]); bool base=step==0;').replace('for(int rep=0;rep<3;rep++){','long before=disk(); for(int rep=0;rep<1;rep++){').replace('<<checksum<<endl','<<checksum<<","<<cold<<","<<disk()-before<<endl')
Path('pressure.cpp').write_text(src)
