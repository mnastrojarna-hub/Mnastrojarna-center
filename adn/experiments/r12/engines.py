from pathlib import Path
src=Path('../r11/micro.py').read_text().replace('Path("serve.cpp")','Path("../r11/serve.cpp")')
exec(src)
Path('base.h').write_text(Path('micro.cpp').read_text().split('template<bool compact>void run')[0])
