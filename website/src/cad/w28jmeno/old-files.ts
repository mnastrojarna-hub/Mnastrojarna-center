/**
 * Soubory zakázky a složka uživatele ze starého jména programu (MNCAD): rozdělaná zakázka se po aktualizaci nesmí ztratit
 * ani zůstat bez klíče podpisu a neodeslaná hlášení musí odejít. Jen Node (CLI, MCP).
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { noteBug } from "../w28hlaseni/quiet";

const OLD_FILE = /^(?:\.mncad-[a-z]+(?:\.zaloha)?\.jsonl?|mncad-(?:sealed-)?reports\.json|session\.mncad-ws)$/;

/** soubory zakázky ve výstupní složce dostanou nové jméno (nové už existuje = starý zůstane, nic se nepřepíše) */
export function adoptOldOut(dir: string): string[] {
  const done: string[] = [];
  let names: string[] = [];
  try {
    names = fs.readdirSync(dir).filter((n) => OLD_FILE.test(n));
  } catch {
    return done; // složka ještě není
  }
  for (const n of names) {
    const to = n.replace("mncad", "mcad");
    try {
      if (fs.existsSync(path.join(dir, to))) continue;
      // relaci může volající jmenovat starým jménem (--resume session.mncad-ws), proto se jen zkopíruje
      if (n.startsWith("session.")) fs.copyFileSync(path.join(dir, n), path.join(dir, to), fs.constants.COPYFILE_EXCL);
      else fs.renameSync(path.join(dir, n), path.join(dir, to));
      done.push(to);
    } catch (e) {
      noteBug(e, "old-files.adoptOldOut");
    }
  }
  return done;
}

/** `~/.mncad` (klíč podpisu, schránka hlášení, volba cloudu) a token serveru → nové jméno; původní složka zůstane */
export function adoptOldHome(home: string = os.homedir(), env: Record<string, string | undefined> = process.env): void {
  const conf = env.XDG_CONFIG_HOME && path.isAbsolute(env.XDG_CONFIG_HOME) ? env.XDG_CONFIG_HOME : path.join(home, ".config");
  for (const [from, to] of [[path.join(home, ".mncad"), path.join(home, ".mcad")], [path.join(conf, "mncad"), path.join(conf, "mcad")]]) {
    try {
      if (fs.existsSync(to) || !fs.lstatSync(from).isDirectory()) continue;
      fs.cpSync(from, to, { recursive: true, errorOnExist: false, force: false, preserveTimestamps: true });
      fs.chmodSync(to, fs.statSync(from).mode & 0o777);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") noteBug(e, "old-files.adoptOldHome");
    }
  }
}
