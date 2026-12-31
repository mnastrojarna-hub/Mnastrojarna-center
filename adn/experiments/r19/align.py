"""Re-evaluate the opponent's byte controls at exactly the R14 positions.
Usage from a fresh directory: python align.py r09/lm.py data r11 op r14/summary.csv
Supply trusted sources at the revisions specified in README.md.
"""
import csv
import sys
from pathlib import Path

src = Path(sys.argv[4]) / 'deeper_table.py'
# Use the original count estimator, stopping before its top-level sweep.
code, sep, _ = src.read_text().partition('\nwant = {')
if not sep or code.count('p[:, 31:]') != 1:
    raise ValueError('unexpected version of deeper_table.py')
ns = {'__file__': str(src), '__name__': 'aligned'}
code = code.replace('p[:, 31:]', 'p[:, 31:95]')  # p column 0 is target byte 2
exec(compile(code, str(src), 'exec'), ns)
with open(sys.argv[5], newline='') as f:
    rows = list(csv.DictReader(f))
base, tower = rows[0], rows[-1]
assert (base['mask'], tower['mask'], tower['k']) == ('0', '7', '2')
assert ns['test'].shape == (7000, 97)
with open('aligned.csv', 'w', newline='') as f:
    out = csv.writer(f)
    out.writerow(['model','source','n_targets','MB','bpb','seconds_r14'])
    for depth, limit in [(5, 8), (6, 16)]:
        b, size = ns['score'](ns['levels'](depth), ns['test'], limit)
        if depth == 5:
            assert abs(b - float(base['bpb'])) < 2e-6 and abs(size - float(base['MB'])) < 2e-5, (b,size)
        out.writerow([f'depth{depth}_min{limit}', 'recomputed', 448000, size, round(b, 9), ''])
    for name, row in [('micro','base'), ('tower','abc')]:
        r = base if row == 'base' else tower
        out.writerow([name, 'published_R14', 448000, r['MB'], r['bpb'], r['seconds']])
print(Path('aligned.csv').read_text())
