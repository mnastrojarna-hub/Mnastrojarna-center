/**
 * Přestavba velké scény po krátkých kouscích (VE28-02): okno mezi nimi kreslí a přijímá vstup, dosavadní podoba zůstává vidět až do
 * závěrečné výměny. Novější zadání starší rozdělané nahradí; přicházejí-li ale zadání rychleji, než se stihnou postavit (přehrávání
 * studie), rozdělané se dokončí a teprve potom přijde na řadu poslední.
 */
import { yieldNow } from "@/cad/yield-main";
import { noteBug } from "@/cad/w28hlaseni/quiet";

/** krok práce; "hold" = od teď se práce nesmí přerušit, musí doběhnout do konce */
export type Work = Generator<"hold" | void, void, void>;
/** nejdelší souvislá práce [ms] */
const SLICE_MS = 12;
/** jak dlouho smí novější zadání rušit starší, než se jedno nechá dokončit */
const STARVE_MS = 400;

export class SliceJob {
  private cur: { gen: Work; hold: boolean } | null = null;
  private next: (() => Work) | null = null;
  private waiting = 0;

  get busy(): boolean {
    return !!this.cur;
  }
  /** `now` = celé hned (malá sestava) */
  start(make: () => Work, now: boolean): void {
    if (now) {
      this.cancel();
      for (const _ of make()) void _;
      return;
    }
    if (this.cur && (this.cur.hold || performance.now() - this.waiting > STARVE_MS)) return void (this.next = make);
    if (this.cur) this.cur.gen.return();
    else this.waiting = performance.now();
    this.go(make());
  }
  /** dokončí rozdělané hned – před snímkem obrazu nebo tažením dílu */
  finish(): void {
    while (this.cur) {
      const c = this.cur;
      for (const _ of c.gen) void _;
      this.done(c, true);
    }
  }
  /** zahodí rozdělané (jiná scéna, zavřené okno) */
  cancel(): void {
    this.next = null;
    const c = this.cur;
    this.cur = null;
    c?.gen.return();
  }

  private go(gen: Work): void {
    const c = (this.cur = { gen, hold: false });
    void this.loop(c);
  }
  private async loop(c: { gen: Work; hold: boolean }): Promise<void> {
    try {
      for (;;) {
        await yieldNow();
        const end = performance.now() + SLICE_MS;
        do {
          if (this.cur !== c) return;
          const r = c.gen.next();
          if (r.done) return this.done(c);
          if (r.value === "hold") c.hold = true;
        } while (performance.now() < end);
      }
    } catch (e) {
      noteBug(e, "slice-job.loop");
      this.done(c);
    }
  }
  private done(c: object, sync = false): void {
    if (this.cur !== c) return;
    const make = this.next;
    this.cur = this.next = null;
    if (!make) return;
    this.waiting = performance.now();
    if (sync) this.cur = { gen: make(), hold: false };
    else this.go(make());
  }
}
