// Čitelnost a dotyk: v oknech podle `sel` najde text s kontrastem pod 4,5 (velký pod 3) a na telefonu ovládání menší než 44 px.
// Vypnuté prvky se neměří. Dotyková plocha = prvek, u přepínačů jejich popisek, případně zvětšená plocha ::after.
const OKNA = '[data-command-window], [data-okno-panel], [role=dialog], .cad-okno-telo, [data-visbar], .cad-hlaska';
const citelnost = (p, sel = OKNA, tel = false) => p.evaluate(([sel, tel]) => {
  const P = (c) => { const m = (c.match(/[\d.]+/g) || [0, 0, 0, 0]).map(Number); return [m[0], m[1], m[2], m[3] ?? 1]; };
  const L = (c) => { const f = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  const mix = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const name = (e) => (e.textContent.trim() || e.title || e.getAttribute('aria-label') || e.value || e.placeholder || e.type || e.tagName).slice(0, 28);
  const K = new Map(), T = new Map(), seen = new Set(); let texty = 0, prvky = 0;
  for (const r of document.querySelectorAll(sel)) {
    if (!r.offsetWidth || getComputedStyle(r).visibility === 'hidden') continue;
    for (const e of r.querySelectorAll('*')) {
      if (seen.has(e)) continue; seen.add(e);
      const q = e.getBoundingClientRect(), c = getComputedStyle(e);
      if (!q.width || !q.height || c.visibility === 'hidden' || c.opacity === '0' || e.closest(':disabled, [aria-disabled=true]')) continue;
      const pole = e.matches('input:not([type=range],[type=checkbox],[type=radio],[type=color],[type=file]), select, textarea') && (e.value || e.placeholder);
      if (!e.closest('svg') && (pole || [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))) {
        texty++;
        const st = []; let img = false, op = 1;
        for (let x = e; x; x = x.parentElement) { const g = getComputedStyle(x); op *= +g.opacity; if (g.backgroundImage !== 'none') img = true; const k = P(g.backgroundColor); if (k[3] > 0) { st.push(k); if (k[3] === 1) break; } }
        if (!img) {
          const bg = st.reverse().reduce((a, k) => mix(k, a), [255, 255, 255, 1]);
          const f = P(c.color); f[3] *= op;
          const [a, b] = [L(mix(f, bg)), L(bg)].sort((x, y) => y - x);
          const v = (a + 0.05) / (b + 0.05), px = parseFloat(c.fontSize);
          if (v < (px >= 24 || (px >= 18.66 && +c.fontWeight >= 700) ? 3 : 4.5)) K.set(name(e), `${v.toFixed(2)} ${c.color} ${String(e.className).slice(0, 60)}`);
        }
      }
      if (tel && e.matches('button, select, input:not([type=hidden]), textarea, a[href], summary, [role=button], [role=tab]')) {
        prvky++;
        let w = q.width, h = q.height;
        const l = e.closest('label');
        if (l && /checkbox|radio|file|color/.test(e.type || '')) { const z = l.getBoundingClientRect(); w = Math.max(w, z.width); h = Math.max(h, z.height); }
        for (const s of ['::after', '::before']) { const g = getComputedStyle(e, s); if (g.content !== 'none' && g.position === 'absolute') { w = Math.max(w, parseFloat(g.width) || 0); h = Math.max(h, parseFloat(g.height) || 0); } }
        if (w < 43.5 || h < 43.5) T.set(name(e), `${Math.round(w)}×${Math.round(h)} ${e.tagName} ${String(e.className).slice(0, 60)}`);
      }
    }
  }
  return { texty, prvky, kontrast: [...K], dotyk: [...T] };
}, [sel, tel]);
module.exports = { citelnost, OKNA };
