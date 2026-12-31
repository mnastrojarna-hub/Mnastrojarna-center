from pathlib import Path
src=Path('../r12/prepare.py').read_text().replace('  rows=rows[:110000]',"""  Path('fresh.bin').write_bytes(b''.join(rows[110000:]))
  Path('fresh.labels').write_bytes(bytes(labels[w] for w in rows[110000:]))
  rows=rows[:110000]""")
exec(src)
