/** Seznam odeslaných odkazů v CLI (SO28-03): `~/.mcad/links.json` jen pro vlastníka – práva změní i další běh nebo agent. */
import fs from "node:fs";
import path from "node:path";
import { sealKeyFile } from "../w25jobfix/job-seal";
import { setSentStore } from "./sent-links";

export function installSentLinks(): void {
  const file = path.join(path.dirname(sealKeyFile()), "links.json");
  setSentStore({
    read: () => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null),
    write: (s) => {
      fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
      const tmp = `${file}.${process.pid}`;
      fs.writeFileSync(tmp, s, { mode: 0o600 });
      fs.renameSync(tmp, file);
    },
  });
}
