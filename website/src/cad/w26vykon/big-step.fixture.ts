/** Syntetická sestava STEP pro zkoušky dělení (big-step.test.ts, lite-version.test.ts). */
/** `n` dílů (bod + plocha) v jedné sestavě; čísla entit jdou za sebou jako ze zapisovače */
export function asm(n: number, eol = "\n"): string {
  const l: string[] = [];
  let id = 0;
  const add = (t: string) => (l.push(`#${++id} = ${t};`), id);
  const ctx = add("( GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNIT_ASSIGNED_CONTEXT((#2)) REPRESENTATION_CONTEXT('','') )");
  add("( LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.) )");
  const org = add("CARTESIAN_POINT('',(0.,0.,0.))");
  const z = add("DIRECTION('',(0.,0.,1.))");
  const x = add("DIRECTION('',(1.,0.,0.))");
  const ax0 = add(`AXIS2_PLACEMENT_3D('',#${org},#${z},#${x})`);
  const product = (name: string, items: string) => {
    const p = add(`PRODUCT('${name}','${name}; čep ''A''','',())`);
    const pdf = add(`PRODUCT_DEFINITION_FORMATION('','',#${p})`);
    const pd = add(`PRODUCT_DEFINITION('design','',#${pdf},$)`);
    const pds = add(`PRODUCT_DEFINITION_SHAPE('','',#${pd})`);
    const rep = add(`SHAPE_REPRESENTATION('',(${items}),#${ctx})`);
    add(`SHAPE_DEFINITION_REPRESENTATION(#${pds},#${rep})`);
    return { pd, rep };
  };
  const root = product("Linka", `#${ax0}`);
  for (let i = 0; i < n; i++) {
    const p1 = add(`CARTESIAN_POINT('',(${i}.,0.,0.))`);
    const p2 = add(`CARTESIAN_POINT('',(${i + 10}.,20.,${i % 7}.5))`);
    const face = add(`ADVANCED_FACE('',(#${p1},#${p2}),$,.T.)`);
    const c = product(`Dil ${i}`, `#${face}`);
    const at = add(`CARTESIAN_POINT('',(${i * 5}.,0.,0.))`);
    const ax = add(`AXIS2_PLACEMENT_3D('',#${at},#${z},#${x})`);
    const idt = add(`ITEM_DEFINED_TRANSFORMATION('','',#${ax0},#${ax})`);
    const rr = add(`( REPRESENTATION_RELATIONSHIP('','',#${c.rep},#${root.rep}) REPRESENTATION_RELATIONSHIP_WITH_TRANSFORMATION(#${idt}) SHAPE_REPRESENTATION_RELATIONSHIP() )`);
    const nauo = add(`NEXT_ASSEMBLY_USAGE_OCCURRENCE('${i}','v${i}','',#${root.pd},#${c.pd},$)`);
    const pds = add(`PRODUCT_DEFINITION_SHAPE('','',#${nauo})`);
    add(`CONTEXT_DEPENDENT_SHAPE_REPRESENTATION(#${rr},#${pds})`);
  }
  return ["ISO-10303-21;", "HEADER;", "FILE_SCHEMA(('AUTOMOTIVE_DESIGN'));", "ENDSEC;", "DATA;", "/* komentář; se středníkem */", ...l, "ENDSEC;", "END-ISO-10303-21;", ""].join(eol);
}
