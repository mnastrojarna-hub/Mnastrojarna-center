/** proč skript z odkazu asistenta nesmí daný řádek mít – text pro člověka v prohlížeči (server má vlastní v texts.ts) */
import { tr } from "../i18n";
import type { Blocked } from "./policy";

export function blockedText(why: Blocked): string {
  switch (why) {
    case "settings":
      return tr("skript z odkazu nesmí měnit nastavení");
    case "report":
      return tr("skript z odkazu nesmí řídit hlášení ani přísný režim");
    case "files":
      return tr("skript z odkazu nemá přístup k souborům");
    case "cloud":
      return tr("skript z odkazu nesmí pracovat s cloudem");
    case "app":
      return tr("skript z odkazu nemůže ovládat okna aplikace");
    case "link":
      return tr("sdílený odkaz vytvoří až člověk tlačítkem Sdílet");
  }
}
