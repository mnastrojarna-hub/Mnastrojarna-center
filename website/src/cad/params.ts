/**
 * Parametry dílu: bezpečný vyhodnocovač výrazů (bez eval/Function), proměnné (rovnice),
 * vazby parametrů prvků na výrazy a stavy (konfigurace) – obdoba „Správce rovnic“ v ZW3D/Inventoru.
 * Goniometrické funkce pracují ve stupních.
 */
import { tr } from "./i18n";
import type { CadDoc, Feature, Variable } from "./types";
import { noteBug } from "./w28hlaseni/quiet";

type Tok = { t: "num"; v: number } | { t: "id"; v: string } | { t: "op"; v: string };

const FUNCS: Record<string, (...a: number[]) => number> = {
  sin: (x) => Math.sin((x * Math.PI) / 180),
  cos: (x) => Math.cos((x * Math.PI) / 180),
  tan: (x) => Math.tan((x * Math.PI) / 180),
  asin: (x) => (Math.asin(x) * 180) / Math.PI,
  acos: (x) => (Math.acos(x) * 180) / Math.PI,
  atan: (x) => (Math.atan(x) * 180) / Math.PI,
  sqrt: Math.sqrt,
  abs: Math.abs,
  min: (...a) => Math.min(...a),
  max: (...a) => Math.max(...a),
  round: Math.round,
  floor: Math.floor,
  ceil: Math.ceil,
};
const CONSTS: Record<string, number> = { pi: Math.PI, PI: Math.PI };

export const EXPR_FUNCTIONS = Object.keys(FUNCS);

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  const s = src.replace(/^\s*=/, "");
  // Desetinná čárka: platí, pokud výraz nevolá funkci, nebo jsou argumenty oddělené středníkem (jako v Excelu).
  const commaDecimal = s.includes(";") || !/[A-Za-z_\u00C0-\u024F]\s*\(/.test(s);
  const numRe = commaDecimal ? /^(\d+(?:[.,]\d+)?|\d+\.|[.,]\d+)(?:e[-+]?\d+)?/i : /^(\d+(?:\.\d+)?|\d+\.|\.\d+)(?:e[-+]?\d+)?/i;
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    // číslo (desetinná čárka i tečka, exponent)
    const num = numRe.exec(s.slice(i));
    if (num) {
      out.push({ t: "num", v: Number(num[0].replace(",", ".")) });
      i += num[0].length;
      continue;
    }
    const id = /^[A-Za-z_À-ɏ][A-Za-z0-9_À-ɏ]*/.exec(s.slice(i));
    if (id) {
      out.push({ t: "id", v: id[0] });
      i += id[0].length;
      continue;
    }
    if ("+-*/^(),;".includes(c)) {
      out.push({ t: "op", v: c === ";" ? "," : c });
      i++;
      continue;
    }
    throw new Error(tr("Neplatný znak „{0}“ ve výrazu.", c));
  }
  return out;
}

/** Názvy proměnných, na které výraz odkazuje (bez funkcí a konstant). */
export function exprRefs(expr: string): string[] {
  try {
    const toks = tokenize(expr);
    const refs = new Set<string>();
    toks.forEach((t, k) => {
      if (t.t !== "id") return;
      const next = toks[k + 1];
      if (next?.t === "op" && next.v === "(") return; // volání funkce
      if (t.v in CONSTS) return;
      refs.add(t.v);
    });
    return [...refs];
  } catch (bug0) {
    noteBug(bug0, "params.exprRefs");
    return [];
  }
}

/** Vyhodnotí výraz; neznámá proměnná nebo chyba syntaxe → Error s českou zprávou. */
export function evalExpr(expr: string, scope: Record<string, number> = {}): number {
  const toks = tokenize(expr);
  if (!toks.length) throw new Error(tr("Prázdný výraz."));
  let p = 0;
  const peek = () => toks[p];
  const isOp = (v: string) => peek()?.t === "op" && peek()!.v === v;
  const expect = (v: string) => {
    if (!isOp(v)) throw new Error(tr("Ve výrazu chybí „{0}“.", v));
    p++;
  };

  // expr := term (('+'|'-') term)*
  const parseExpr = (): number => {
    let v = parseTerm();
    while (isOp("+") || isOp("-")) {
      const op = toks[p++].v;
      const r = parseTerm();
      v = op === "+" ? v + r : v - r;
    }
    return v;
  };
  // term := unary (('*'|'/') unary)*
  const parseTerm = (): number => {
    let v = parseUnary();
    while (isOp("*") || isOp("/")) {
      const op = toks[p++].v;
      const r = parseUnary();
      if (op === "/" && r === 0) throw new Error(tr("Dělení nulou."));
      v = op === "*" ? v * r : v / r;
    }
    return v;
  };
  // unary := ('-'|'+') unary | power
  const parseUnary = (): number => {
    if (isOp("-")) {
      p++;
      return -parseUnary();
    }
    if (isOp("+")) {
      p++;
      return parseUnary();
    }
    return parsePower();
  };
  // power := primary ('^' unary)?   (pravě asociativní)
  const parsePower = (): number => {
    const b = parsePrimary();
    if (isOp("^")) {
      p++;
      return Math.pow(b, parseUnary());
    }
    return b;
  };
  const parsePrimary = (): number => {
    const t = toks[p];
    if (!t) throw new Error(tr("Neúplný výraz."));
    if (t.t === "num") {
      p++;
      return t.v;
    }
    if (t.t === "op" && t.v === "(") {
      p++;
      const v = parseExpr();
      expect(")");
      return v;
    }
    if (t.t === "id") {
      p++;
      if (isOp("(")) {
        const fn = FUNCS[t.v.toLowerCase()];
        if (!fn) throw new Error(tr("Neznámá funkce „{0}“.", t.v));
        p++;
        const args: number[] = [];
        if (!isOp(")")) {
          args.push(parseExpr());
          while (isOp(",")) {
            p++;
            args.push(parseExpr());
          }
        }
        expect(")");
        return fn(...args);
      }
      if (t.v in scope) return scope[t.v];
      if (t.v in CONSTS) return CONSTS[t.v];
      throw new Error(tr("Neznámá proměnná „{0}“.", t.v));
    }
    throw new Error(tr("Neočekávané „{0}“ ve výrazu.", t.v));
  };

  const v = parseExpr();
  if (p < toks.length) throw new Error(tr("Neočekávané „{0}“ ve výrazu.", toks[p].v));
  if (!Number.isFinite(v)) throw new Error(tr("Výsledek výrazu není konečné číslo."));
  return v;
}

/** Je text výraz (ne jen číslo)? Číslo s desetinnou čárkou výraz není. */
export function isExpression(text: string) {
  const t = text.trim();
  if (!t) return false;
  if (t.startsWith("=")) return true;
  return /[A-Za-z_À-ɏ]/.test(t);
}

export const VAR_NAME = /^[A-Za-z_À-ɏ][A-Za-z0-9_À-ɏ]*$/;

/**
 * Vyhodnotí proměnné v pořadí závislostí. `overrides` (ze stavu/konfigurace) přepíší výraz pevnou hodnotou.
 * Cyklus nebo chyba se hlásí u konkrétní proměnné, ostatní se vyhodnotí.
 */
export function resolveVariables(vars: Variable[] = [], overrides: Record<string, number> = {}): { values: Record<string, number>; errors: Record<string, string> } {
  const values: Record<string, number> = {};
  const errors: Record<string, string> = {};
  const byName = new Map<string, Variable>();
  for (const v of vars) {
    if (!VAR_NAME.test(v.name)) errors[v.name] = tr("Neplatný název proměnné (písmena, číslice, podtržítko; nesmí začínat číslicí).");
    else if (byName.has(v.name)) errors[v.name] = tr("Proměnná je definovaná vícekrát.");
    else if (v.name in FUNCS || v.name in CONSTS) errors[v.name] = tr("Název je vyhrazen pro funkci/konstantu.");
    else byName.set(v.name, v);
  }
  const state = new Map<string, "visiting" | "done">();
  const visit = (name: string, chain: string[]): boolean => {
    if (state.get(name) === "done") return name in values;
    if (state.get(name) === "visiting") {
      const cyc = [...chain.slice(chain.indexOf(name)), name].join(" → ");
      for (const n of chain.slice(chain.indexOf(name))) errors[n] = tr("Cyklická závislost: {0}", cyc);
      return false;
    }
    const v = byName.get(name);
    if (!v) return false;
    state.set(name, "visiting");
    if (name in overrides && Number.isFinite(overrides[name])) {
      values[name] = overrides[name];
      state.set(name, "done");
      return true;
    }
    let ok = true;
    for (const ref of exprRefs(v.expr)) {
      if (!byName.has(ref)) continue; // chybějící proměnnou nahlásí evalExpr
      if (!visit(ref, [...chain, name])) ok = false;
    }
    if (ok && !errors[name]) {
      try {
        values[name] = evalExpr(v.expr, values);
      } catch (e) {
        errors[name] = (e as Error).message;
      }
    } else if (!errors[name]) errors[name] = tr("Závisí na proměnné s chybou.");
    state.set(name, "done");
    return name in values;
  };
  for (const name of byName.keys()) visit(name, []);
  return { values, errors };
}

/** Zapíše číslo na cestu „size.0“ / „distance“ v (klonovaném) prvku. Vrací false, pokud cesta neexistuje. */
export function setPath(obj: Record<string, unknown>, path: string, value: number): boolean {
  const parts = path.split(".");
  let cur: unknown = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (cur == null || typeof cur !== "object") return false;
    cur = (cur as Record<string, unknown>)[parts[i]];
  }
  const last = parts[parts.length - 1];
  if (cur == null || typeof cur !== "object" || !(last in (cur as object))) return false;
  if (typeof (cur as Record<string, unknown>)[last] !== "number") return false;
  (cur as Record<string, unknown>)[last] = value;
  return true;
}

export function getPath(obj: unknown, path: string): number | undefined {
  let cur: unknown = obj;
  for (const k of path.split(".")) {
    if (cur == null || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[k];
  }
  return typeof cur === "number" ? cur : undefined;
}

/** Hodnoty parametrů v jednotkách uložených v dokumentu (průměr → poloměr apod. řeší UI převodem výrazu). */
export function resolveDoc(doc: CadDoc): { doc: CadDoc; values: Record<string, number>; errors: string[] } {
  const errors: string[] = [];
  const cfg = doc.activeConfig ? doc.configs?.find((c) => c.id === doc.activeConfig) : undefined;
  const { values, errors: verr } = resolveVariables(doc.variables, cfg?.values ?? {});
  for (const [n, e] of Object.entries(verr)) errors.push(`${n}: ${e}`);

  const bindings = doc.bindings ?? {};
  const hasBindings = Object.keys(bindings).length > 0;
  const suppressed = new Set(cfg?.suppressed ?? []);
  if (!hasBindings && !suppressed.size) return { doc, values, errors };

  const features: Feature[] = doc.features.map((f) => (suppressed.has(f.id) || Object.keys(bindings).some((k) => k.startsWith(f.id + ":")) ? (structuredCloneSafe(f) as Feature) : f));
  const byId = new Map(features.map((f) => [f.id, f]));
  for (const f of features) if (suppressed.has(f.id)) f.suppressed = true;
  for (const [key, expr] of Object.entries(bindings)) {
    const k = key.indexOf(":");
    const fid = key.slice(0, k);
    const path = key.slice(k + 1);
    const f = byId.get(fid);
    if (!f) continue; // vazba na smazaný prvek – ignorovat
    try {
      const v = evalExpr(expr, values);
      if (!setPath(f as unknown as Record<string, unknown>, path, v)) errors.push(tr("{0}: parametr „{1}“ neexistuje.", f.name, path));
    } catch (e) {
      errors.push(`${f.name} (${path}): ${(e as Error).message}`);
    }
  }
  return { doc: { ...doc, features }, values, errors };
}

function structuredCloneSafe<T>(v: T): T {
  return typeof structuredClone === "function" ? structuredClone(v) : (JSON.parse(JSON.stringify(v)) as T);
}

const ID_CH = "[\\p{L}\\p{N}_]";
/** Přepíše odkazy na proměnnou `from` ve výrazu na `to` (celá slova, ne volání funkcí). */
export function renameInExpr(expr: string, from: string, to: string): string {
  const esc = from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return expr.replace(new RegExp(`(?<!${ID_CH})${esc}(?!${ID_CH}|\\s*\\()`, "gu"), to);
}

/** B41 / NAV-03: přejmenování proměnné přepíše i všechny závislosti (výrazy proměnných, vazby parametrů, hodnoty konfigurací). */
export function renameVariable(doc: CadDoc, from: string, to: string): CadDoc {
  if (!to || from === to) return doc;
  if ((doc.variables ?? []).some((v) => v.name === to)) throw new Error(tr("Proměnná „{0}“ už existuje.", to));
  const variables = (doc.variables ?? []).map((v) => ({ ...v, name: v.name === from ? to : v.name, expr: renameInExpr(v.expr, from, to) }));
  const bindings = doc.bindings ? Object.fromEntries(Object.entries(doc.bindings).map(([k, e]) => [k, renameInExpr(e, from, to)])) : doc.bindings;
  const configs = doc.configs?.map((c) => (c.values && from in c.values ? { ...c, values: Object.fromEntries(Object.entries(c.values).map(([k, v]) => [k === from ? to : k, v])) } : c));
  return { ...doc, variables, ...(bindings ? { bindings } : {}), ...(configs ? { configs } : {}) };
}

/** Kde je proměnná použitá (názvy proměnných a vazeb), pro dotaz před smazáním. */
export function variableUses(doc: CadDoc, name: string): string[] {
  const uses: string[] = [];
  for (const v of doc.variables ?? []) if (v.name !== name && exprRefs(v.expr).includes(name)) uses.push(v.name);
  for (const [k, e] of Object.entries(doc.bindings ?? {})) {
    if (!exprRefs(e).includes(name)) continue;
    const [fid, path] = [k.slice(0, k.indexOf(":")), k.slice(k.indexOf(":") + 1)];
    uses.push(`${doc.features.find((f) => f.id === fid)?.name ?? fid} · ${path}`);
  }
  return uses;
}

/** NAV-04: smazání použité proměnné – do závislých výrazů se dosadí její poslední hodnota (model se nezmění). */
export function deleteVariable(doc: CadDoc, name: string): CadDoc {
  const { values } = resolveDoc(doc);
  const val = values[name];
  const lit = val == null || !Number.isFinite(val) ? null : String(Math.round(val * 1e9) / 1e9);
  const sub = (e: string) => (lit != null && exprRefs(e).includes(name) ? renameInExpr(e, name, `(${lit})`) : e);
  const variables = (doc.variables ?? []).filter((v) => v.name !== name).map((v) => ({ ...v, expr: sub(v.expr) }));
  const bindings = doc.bindings ? Object.fromEntries(Object.entries(doc.bindings).map(([k, e]) => [k, sub(e)])) : doc.bindings;
  return { ...doc, variables, ...(bindings ? { bindings } : {}) };
}

/** NAV-07 / B42: zrušení vazby parametru ponechá aktuální vyhodnocenou hodnotu (ne starou uloženou v prvku). */
export function unbindParam(doc: CadDoc, key: string): CadDoc {
  const { doc: rd } = resolveDoc(doc);
  const k = key.indexOf(":");
  const fid = key.slice(0, k);
  const path = key.slice(k + 1);
  const cur = getPath(rd.features.find((f) => f.id === fid), path);
  const bindings = { ...(doc.bindings ?? {}) };
  delete bindings[key];
  const features = doc.features.map((f) => {
    if (f.id !== fid || cur == null || !Number.isFinite(cur)) return f;
    const c = structuredCloneSafe(f);
    setPath(c as unknown as Record<string, unknown>, path, cur);
    return c;
  });
  return { ...doc, features, bindings };
}

/**
 * QA3-U45: hodnoty nového stavu dílu – jen proměnné zadané číslem. Odvozené proměnné (výraz z jiných, např.
 * `sirka = delka/2`) se do stavu nezapisují, takže jejich výraz dál platí i ve stavu; přepsat je jde vědomě v editaci stavu.
 */
export function configSnapshot(vars: Variable[], values: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const v of vars) {
    const plain = Number(String(v.expr).trim().replace(",", "."));
    if (String(v.expr).trim() !== "" && Number.isFinite(plain) && Number.isFinite(values[v.name])) out[v.name] = values[v.name];
  }
  return out;
}
