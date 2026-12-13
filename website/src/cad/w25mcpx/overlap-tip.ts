/**
 * Vlna 25, kolo 12 (mcpx) – T04 cizího agenta: rada k ⚠ drawing.overlap nabízela u kóty `posun="dx dy"`,
 * který `výkres upravit` u kóty ani u popisu díry nepřijme (✗ op.failed „lze: odsazení, text, přípona, pomocná“).
 * Rada proto nabízí u každého druhu značky jen úpravu, kterou `výkres upravit` u něj skutečně přijme:
 * kóta → `odsazení=…`, poznámka / text / značky → `posun="dx dy"`; popis díry posunout nelze (jen přípona) –
 * odsune se celý pohled.
 */
import { tr } from "../i18n";

export function textOverlapTip(): string {
  return tr("kótu odsuňte (výkres upravit <id> odsazení=…), poznámku nebo text posuňte (výkres upravit <id> posun=\"dx dy\"); popis díry posunout nejde – posuňte pohled (výkres pohled … poloha …)");
}
