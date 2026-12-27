// První parametr zkoušky je složka na snímky. Adresa programu patří do E2E_BASE: zadaná omylem jako první parametr založila ve
// zdrojích složku „http:“ a snímky z cad-tips se dostaly do repozitáře.
if (/^https?:/.test(process.argv[2] || '')) {
  console.error(`První parametr má být složka na snímky, ne adresa. Spusťte: E2E_BASE=${process.argv[2]} node ${process.argv[1]} <složka>`);
  process.exit(2);
}
