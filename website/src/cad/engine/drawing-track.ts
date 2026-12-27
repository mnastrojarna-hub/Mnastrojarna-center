/**
 * Bloky příkazů výkresu a vyhodnocení listů za běh skriptu (CAD-HEADLESS-NAVRH.md kap. 5.3; balík B4).
 *
 * * **Blok** = po sobě jdoucí příkazy `výkres …` (přepnutí listu `výkres list …` blok uzavře). Na konci bloku se znovu
 *   ověří překryvy a přesahy rámečku poznámek z příkazů bloku (pozdější `výkres upravit … posun=` je může opravit) a
 *   v přísném režimu se spočítá aktivní list – varování listu jdou na řádek posledního příkazu bloku (`data.lines`).
 * * **Konec běhu** (normální i přísný režim): každý list, který běh měnil, se spočítá jednou v konečném stavu dokumentu;
 *   nálezy, které už protokol má (blok, `výkres stav`, export), se neopakují. Normální režim tak hlásí totéž co přísný
 *   (např. ✗ `drawing.section-miss`), jen bez zastavení – nezávisle na tom, jestli se list exportuje (`--formats`).
 */
import { staleCopyText } from "../asm-refresh";
import { staleIn } from "../w25asm17/stale-guard";
import { isCancelled } from "../kernel-client";
import type { CadDoc } from "../types";
import { drawExtras } from "./asm-status";
import { codeText, type Code, type CodeLevel } from "./codes";
import type { OpCtx } from "./ops/registry";
import { asmHooks } from "./ops/util";
import type { Entry } from "./protocol-types";
import { runOf } from "./run-doc";
import { drawingMemo, evaluateSheet, recheckIssue, sameSheetFinding, sheetIssue, sheetIssueText, sheetLabel, type SheetIssue } from "./sheet-eval";
import { tr } from "../i18n";
import { verifyKey } from "./verify";

type Pending = NonNullable<ReturnType<typeof runOf>["drawIssues"]>[number];
type Touched = { key: string; sheetId: string; lines: number[]; docName: string };

const errMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

export class DrawingTracker {
  private block: number[] = [];
  private pending: Pending[] = [];
  /** listy, které běh měnil (klíč dokumentu běhu + id listu) → řádky posledního bloku */
  private readonly touched = new Map<string, Touched>();

  constructor(private readonly ctx: OpCtx) {}

  /** blok příkazů výkresu je otevřený */
  get open(): boolean {
    return this.block.length > 0;
  }
  /** řádek posledního příkazu otevřeného bloku (0 = žádný blok) */
  get lastLine(): number {
    return this.block[this.block.length - 1] ?? 0;
  }

  /** po příkazu výkresu: řádek do bloku a nálezy, které rozhodne konec bloku */
  add(line: number): void {
    const r = runOf(this.ctx);
    this.block.push(line);
    if (r.drawIssues?.length) this.pending.push(...r.drawIssues.splice(0));
  }

  /**
   * Konec bloku: překryvy poznámek, které pořád trvají (na řádku příkazu, který je způsobil), v přísném režimu (`strict`)
   * i varování aktivního listu na řádku posledního příkazu bloku. Vrací nové záznamy (k rozhodnutí přísného režimu).
   */
  async close(strict: boolean, defer?: (x: SheetIssue) => boolean): Promise<Entry[]> {
    const ctx = this.ctx;
    const rb = ctx.report;
    const before = rb.entries.length;
    const lines = this.block;
    const pending = this.pending;
    this.block = [];
    this.pending = [];
    if (!lines.length) return [];
    const r = runOf(ctx);
    const d = r.doc;
    const line = lines[lines.length - 1];
    const extras = () => drawExtras(ctx.ws, ctx.host.kernel, d, { ...asmHooks(ctx), flat: ctx.host.ui?.bomFlat?.() ?? true });
    const compute = drawingMemo(ctx.host.kernel);
    try {
      for (const p of pending) {
        if (p.issue.kind === "dims-skipped") continue; // vynechané kóty hlásí vyhodnocení listu (stav po celém bloku)
        const chk = await recheckIssue(d, p.issue, compute, extras);
        if (chk.present) {
          this.add1(p.line, "drawing.overlap", d.name, codeText("drawing.overlap", chk.sheet, p.issue.text), lines);
          this.noteKnown(p.issue);
        }
      }
      const { activeSheetIndex } = await import("../drawing-agent");
      const idx = d.kind === "draft" ? -1 : activeSheetIndex(d);
      const sheet = idx >= 0 ? d.drawings?.[idx] : undefined;
      if (sheet) {
        this.touched.set(`${verifyKey(ctx)}\u0000${sheet.id}`, { key: verifyKey(ctx), sheetId: sheet.id, lines, docName: d.name });
        // list jen s kusovníkem (`výkres kusovník list`, vlna 22 bod 17) se mění s listem sestavy – vyhodnotí se na konci běhu taky
        for (const s of d.drawings ?? []) if ((s.options as { bomOnly?: boolean } | undefined)?.bomOnly && s.id !== sheet.id) this.touched.set(`${verifyKey(ctx)}\u0000${s.id}`, { key: verifyKey(ctx), sheetId: s.id, lines, docName: d.name });
        // kolo 17a (w25k17z/strict-defer.ts): `defer` = nález, který pozdější řádek skriptu ještě může převést na „?“ – posoudí ho další blok / konec běhu
        if (strict) for (const x of await evaluateSheet(d, idx, compute, extras, { knownTexts: this.known.get(sheet.id) ?? [] })) if (!defer?.(x)) this.addSheet(line, x, d.name, lines);
        else {
          // R12 (kolo 4, OPP2-23): stav ověření předlohy v okamžiku konce bloku (ne až ze stavu na konci běhu – protokol může
          // vzniknout později a hláška řádku bloku by popisovala budoucí stav); levné, bez jádra
          const [{ refIssue, refStateQuick }, { agentSheet }] = await Promise.all([import("../reference/gate"), import("../drawing-dimcheck")]);
          const ri = refIssue(d, sheet, agentSheet(sheet), await refStateQuick(d, compute as never, extras));
          if (ri) this.addSheet(line, sheetIssue(ri, sheetLabel(d, idx)), d.name, lines);
        }
      }
    } catch (e) {
      if (isCancelled(e)) throw e;
      this.add1(line, "op.failed", d.name, codeText("op.failed", errMessage(e)), lines);
    }
    return rb.entries.slice(before);
  }

  /**
   * Konec běhu: každý list, který běh měnil, v konečném stavu dokumentu (`docOf` = poslední stav dokumentu podle klíče;
   * aktivní dokument běhu = `run.doc`). Nálezy, které protokol už má, se neopakují. Vrací nové záznamy.
   */
  async finish(docOf: (key: string) => CadDoc | undefined): Promise<Entry[]> {
    const ctx = this.ctx;
    const rb = ctx.report;
    const before = rb.entries.length;
    const cur = verifyKey(ctx);
    const compute = drawingMemo(ctx.host.kernel);
    for (const t of this.touched.values()) {
      const d = t.key === cur ? runOf(ctx).doc : docOf(t.key);
      const idx = d?.drawings?.findIndex((s) => s.id === t.sheetId) ?? -1;
      if (!d || idx < 0) continue;
      const line = t.lines[t.lines.length - 1];
      try {
        const extras = () => drawExtras(ctx.ws, ctx.host.kernel, d, { ...asmHooks(ctx), flat: ctx.host.ui?.bomFlat?.() ?? true });
        // nález listu, který protokol už má na jiném řádku (export listu – 22i kolo 7): řádek toho záznamu
        let dupLine: number | null = null;
        // stav předlohy (R12) hlásí konec bloku (stav v té chvíli) – na konci běhu jen souhrn listu níže (kolo 4, OPP2-23)
        for (const x of await evaluateSheet(d, idx, compute, extras, { knownTexts: this.known.get(t.sheetId) ?? [], ref: false })) {
          const at = this.addSheet(line, x, d.name, t.lines);
          if (at !== undefined && dupLine === null) dupLine = at;
        }
        // 22g (kolo 3): list sestavy, jejíž komponenta je kopie starší než díl v záložce, ukazuje v kusovníku / razítku údaje
        // z vložení – ⚠ asm.stale-copy (v konečném stavu) a žádné „✓ bez nálezů“, i když ⚠ zazněl dřív na jiném řádku
        const stale = d.kind === "assembly" ? staleIn(d, ctx.ws) : [];
        for (const sc of stale) this.add1(line, "asm.stale-copy", d.name, staleCopyText(sc), t.lines);
        // 22i: výsledek listu až po vyhodnocení – ✓ jen když list (v konečném stavu) nemá žádný nález na řádcích svého bloku,
        // žádný nález na jiném řádku (export listu s ⚠ – kolo 7, oponentura: dřív „✓ … bez nálezů“ a pak ⚠ téhož listu
        // u exportu) a nepředepsané tolerance dílu jsou zadané (export je bez nich hlásí ⚠) – jinak jen ℹ se slabším tvrzením
        // rady ℹ k ručnímu textu (člověk v GUI – vlna 23, R6) ✓ nezastaví, ale ✓ je nezamlčí: „poznámky: N rad ℹ“
        const hints = rb.entries.filter((e) => e.level === "note" && /^drawing\.(?:notes-|note-|leaders-)/.test(e.code ?? "") && e.code !== "drawing.note-to-title" && this.onBlock(e, d.name, t.lines)).length;
        if (!stale.length && !rb.entries.some((e) => this.findingOf(e, d.name, t.lines))) {
          const label = sheetLabel(d, idx);
          const at = dupLine ?? this.exported.get(`${t.key}\u0000${t.sheetId}`) ?? null;
          const sheet = d.drawings![idx]!;
          // rady ℹ k ručnímu textu se neztratí ani tady: „· ruční text: N rad ℹ“
          const hintTail = hints ? ` · ${tr("ruční text: {0} rad ℹ (pravidla pro agenty, člověka neomezují)", hints)}` : "";
          // výkres podle předlohy neověřený protokolem 1 : 1 (R12) na konci běhu: ne „✓ bez nálezů“
          const { refIssue, refStateQuick } = await import("../reference/gate");
          const ref = refIssue(d, sheet, false, await refStateQuick(d, compute as never, extras));
          if (at !== null) this.sheetNote(line, d.name, tr("výkres: list „{0}“ vyhodnocen – nálezy listu hlásí řádek {1}", label, at) + hintTail, t.lines);
          else if (ref) this.sheetNote(line, d.name, tr("výkres: list „{0}“ vyhodnocen – pohledy, řezy a Chytré kóty bez nálezů; na konci běhu {1} (export listu agenta odmítne, výstup člověka je „pracovní“)", label, ref.text) + hintTail, t.lines);
          // stejná podmínka jako ⚠ exportu (drawing-export.ts `generalTolWarnings`): list dílu bez nepředepsaných tolerancí
          else if (d.kind !== "assembly" && !(await import("../title-block")).generalTolOf(sheet.meta as Parameters<typeof import("../title-block").generalTolOf>[0])) this.sheetNote(line, d.name, tr("výkres: list „{0}“ vyhodnocen – pohledy, řezy a Chytré kóty bez nálezů, nepředepsané tolerance nezadány (export výkresu je hlásí ⚠; výkres nepředepsané ISO 2768-mK)", label) + hintTail, t.lines);
          else this.sheetOk(line, d.name, label, t.lines, hints);
        }
      } catch (e) {
        if (isCancelled(e)) throw e;
        this.add1(line, "op.failed", d.name, codeText("op.failed", errMessage(e)), t.lines);
      }
    }
    return rb.entries.slice(before);
  }

  /**
   * Nálezy listu `sheetId` aktivního dokumentu hned teď (export listu – 22i kolo 6), jen kódů `codes`: na řádky bloku, který
   * list v tomto běhu měnil (jako konec běhu – `finish` je pak neopakuje). false = list běh neměnil (nález ohlásí export sám).
   */
  async reportNow(sheetId: string, codes: readonly string[]): Promise<boolean> {
    const ctx = this.ctx;
    const t = this.touched.get(`${verifyKey(ctx)}\u0000${sheetId}`);
    const d = runOf(ctx).doc;
    const idx = d.drawings?.findIndex((s) => s.id === sheetId) ?? -1;
    if (!t || idx < 0) return false;
    const line = t.lines[t.lines.length - 1];
    const extras = () => drawExtras(ctx.ws, ctx.host.kernel, d, { ...asmHooks(ctx), flat: ctx.host.ui?.bomFlat?.() ?? true });
    for (const x of await evaluateSheet(d, idx, drawingMemo(ctx.host.kernel), extras, { knownTexts: this.known.get(sheetId) ?? [] })) if (codes.includes(x.code)) this.addSheet(line, x, d.name, t.lines);
    return true;
  }

  /** texty poznámek listu, jejichž překryv / přesah rámečku už protokol ohlásil (id listu → texty) – hlášení listu je neopakuje */
  private readonly known = new Map<string, Set<string>>();
  private noteKnown(issue: Pending["issue"]): void {
    const t = (issue.ann as { text?: string } | undefined)?.text;
    if (!issue.sheetId || !t) return;
    const set = this.known.get(issue.sheetId) ?? new Set<string>();
    set.add(t);
    this.known.set(issue.sheetId, set);
  }

  /** záznam dokumentu `doc` na některém z řádků bloku */
  private onBlock(e: Entry, doc: string, lines: number[]): boolean {
    if (e.doc !== undefined && e.doc !== doc) return false;
    const dl = (e.data as { lines?: unknown } | undefined)?.lines;
    return [...(e.lines ?? []), ...(e.line !== null ? [e.line] : []), ...(Array.isArray(dl) ? (dl as number[]) : [])].some((l) => lines.includes(l));
  }

  /** ✗ / ⚠ výkresu (nebo chyba příkazu) dokumentu `doc` na některém z řádků bloku */
  private findingOf(e: Entry, doc: string, lines: number[]): boolean {
    if (e.level !== "error" && !(e.level === "warn" && e.code?.startsWith("drawing."))) return false;
    if (e.doc !== undefined && e.doc !== doc) return false;
    // `data.lines` = řádky bloku (pole); jiné záznamy mohou mít pod `lines` číslo (počet řádků textu) – to řádek skriptu není
    const dl = (e.data as { lines?: unknown } | undefined)?.lines;
    const at = [...(e.lines ?? []), ...(e.line !== null ? [e.line] : []), ...(Array.isArray(dl) ? (dl as number[]) : [])];
    return at.some((l) => lines.includes(l));
  }

  /**
   * Export listů `sheetIds` aktivního dokumentu na řádku `line` ohlásil nález listu (⚠ / ✗ pod zápisem nebo místo něj –
   * 22i kolo 7): vyhodnocení listu na konci běhu pak nepíše „✓ … bez nálezů“, ale ℹ s odkazem na ten řádek.
   */
  exportFindings(sheetIds: readonly string[], line: number): void {
    for (const id of sheetIds) {
      const k = `${verifyKey(this.ctx)}\u0000${id}`;
      if (!this.exported.has(k)) this.exported.set(k, line);
    }
  }
  private readonly exported = new Map<string, number>();

  /** ℹ výsledek listu po vyhodnocení, když „✓ bez nálezů“ by tvrdilo víc, než platí (nález jinde, chybí nepředepsané tolerance) */
  private sheetNote(line: number, doc: string, text: string, lines: number[]): void {
    const o = { doc, text, data: { lines } };
    if (this.ctx.log) this.ctx.log.coded(line, "msg.note", o);
    else this.ctx.report.code("msg.note", { line, ...o });
  }

  /** ✓ listu po vyhodnocení (řádek posledního příkazu bloku): pohledy, řezy a Chytré kóty bez hlášení */
  private sheetOk(line: number, doc: string, sheet: string, lines: number[], hints = 0): void {
    const text = hints ? tr("výkres: list „{0}“ vyhodnocen bez nálezů (pohledy, řezy, Chytré kóty, razítko) · ruční text: {1} rad ℹ (pravidla pro agenty, člověka neomezují)", sheet, hints) : tr("výkres: list „{0}“ vyhodnocen bez nálezů (pohledy, řezy, Chytré kóty, poznámky a razítko)", sheet);
    if (this.ctx.log) this.ctx.log.body.push({ line, text: `✓ ${text}` });
    this.ctx.report.add({ line, level: "ok", text, doc, data: { lines } });
  }

  /** nález listu (hlášení jádra výkresu) na řádku – text s přesným důvodem, úroveň z hlášení (řez mimo těleso = ✗) */
  private addSheet(line: number, x: SheetIssue, doc: string, lines: number[]): number | null | undefined {
    return this.add1(line, x.code, doc, sheetIssueText(x), lines, x.level);
  }

  /**
   * nález na řádku (do konzole i protokolu), pokud ho protokol pro týž dokument ještě nemá; řez mimo těleso = ✗. Vrací
   * `undefined` = zapsáno, jinak řádek záznamu, který týž nález už nese (`null` = záznam bez řádku)
   */
  private add1(line: number, code: Code, doc: string, text: string, lines: number[], level0?: CodeLevel): number | null | undefined {
    const rb = this.ctx.report;
    const level = level0 ?? (code === "drawing.section-miss" ? ("error" as const) : undefined);
    const dup = rb.entries.find((x) => sameSheetFinding(x, { code, doc, text }));
    if (dup) return dup.line ?? null;
    const o = { doc, text, data: { lines }, ...(level ? { level } : {}) };
    if (this.ctx.log) this.ctx.log.coded(line, code, o);
    else rb.code(code, { line, ...o });
  }
}
