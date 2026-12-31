from pathlib import Path
src=Path('update.cpp').read_text()
Path('store.h').write_text(src[:src.index('int main')])
