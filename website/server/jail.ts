/**
 * Uzavřené prostředí jedné úlohy (SV28-02). Úloha je vlastní proces ve vlastních jmenných prostorech jádra Linuxu:
 *  – souborový systém obsahuje jen systémové knihovny, výpočetní program (obojí jen ke čtení) a složku úlohy; disk serveru,
 *    data jiných firem ani klíče v něm nejsou, takže je nejde přečíst ani chybou ve výpočtu;
 *  – síť je prázdná, ostatní procesy nejsou vidět, práva správce nemá a získat je nemůže;
 *  – proměnné prostředí dostane jen vyjmenované, žádné tajné údaje serveru.
 * Když server skončí, jádro úlohu ukončí s ním. Bez těchto prostorů (Windows, macOS, uzamčený kontejner) je oddělení jen na úrovni
 * procesu a ostrý provoz se nespustí.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export type Isolation = "kernel" | "proces";
export type JailConfig = { node: string; cli: string; workDir: string };

/** $1 kořen, $2 složka úlohy, $3 složka programu, $4 node; dál příkaz */
const SCRIPT = `set -eu
R=$1; JOB=$2; CAD=$3; NODE=$4; shift 4
echo 1000 > /proc/self/oom_score_adj 2>/dev/null || :
mount -t tmpfs -o size=8m,mode=755 tmpfs "$R"
cd "$R"
mkdir usr dev tmp proc cad job old
mount --rbind /usr usr
mount -o remount,bind,ro,nosuid,nodev usr
for d in lib lib64 bin; do
  if [ -L "/$d" ]; then cp -P "/$d" "$d"; elif [ -d "/$d" ]; then mkdir "$d"; mount --bind "/$d" "$d"; mount -o remount,bind,ro,nosuid,nodev "$d"; fi
done
mount --bind "$CAD" cad
mount -o remount,bind,ro,nosuid,nodev cad
: > node
mount --bind "$NODE" node
mount -o remount,bind,ro,nosuid,nodev node
mount --bind "$JOB" job
mount -t tmpfs -o size=512m,mode=700,nosuid,nodev tmpfs tmp
for n in null zero urandom random; do : > "dev/$n"; mount --bind "/dev/$n" "dev/$n"; done
mount -t proc -o nosuid,nodev,noexec proc proc
pivot_root . old
cd /
umount -l /old
mount -t tmpfs -o remount,bind,ro,nosuid,nodev tmpfs /
cd /job
exec setpriv --no-new-privs --bounding-set -all --inh-caps -all prlimit --core=0 --nofile=4096 --fsize=8589934592 "$@"`;

/** jen vyjmenované proměnné; prostředí serveru s klíči se nedědí */
const ENV = { PATH: "/usr/bin:/bin:/usr/sbin:/sbin", HOME: "/tmp", TMPDIR: "/tmp", LANG: "C.UTF-8", MCAD_REPORT_URL: "http://127.0.0.1:9/", NODE_OPTIONS: "", MALLOC_ARENA_MAX: "1", MALLOC_MMAP_THRESHOLD_: "262144" } as Record<string, string> as NodeJS.ProcessEnv;

const wrap = (c: JailConfig, job: string, cmd: string[]): string[] => {
  const root = path.join(c.workDir, "koren");
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  return ["setpriv", "--pdeathsig", "KILL", "unshare", "--user", "--map-root-user", "--net", "--ipc", "--uts", "--mount", "--pid", "--fork", "--kill-child", "--", "sh", "-c", SCRIPT, "sh", root, job, path.dirname(c.cli), c.node, ...cmd];
};

/** zkusí prostředí doopravdy: úloha v něm nesmí vidět složku serveru ani síť */
export function probe(c: JailConfig): { isolation: Isolation; why?: string } {
  if (process.platform !== "linux") return { isolation: "proces", why: "jmenné prostory má jen Linux" };
  const job = path.join(c.workDir, "zkouska");
  fs.mkdirSync(job, { recursive: true, mode: 0o700 });
  const look = `const fs=require("fs"),os=require("os");const seen=${JSON.stringify([c.workDir, "/etc/passwd", "/root", "/home"])}.filter((f)=>fs.existsSync(f));const net=Object.values(os.networkInterfaces()).flat().filter((x)=>!x.internal).length;const caps=/CapEff:\\s*0+\\n/.test(fs.readFileSync("/proc/self/status","utf8"));console.log(JSON.stringify({seen,net,caps}))`;
  const [cmd, ...args] = wrap(c, job, ["/node", "-e", look]);
  const r = spawnSync(cmd, args, { env: ENV, encoding: "utf8", timeout: 20_000 });
  if (r.status !== 0) return { isolation: "proces", why: (r.stderr || r.error?.message || `kód ${r.status}`).trim().split("\n")[0].slice(0, 300) };
  const v = JSON.parse(r.stdout) as { seen: string[]; net: number; caps: boolean };
  if (v.seen.length || v.net || !v.caps) return { isolation: "proces", why: `zkouška prostředí neprošla: ${r.stdout.trim()}` };
  return { isolation: "kernel" };
}

/** spustí výpočetní program s argumenty `args` nad složkou úlohy */
export function launch(c: JailConfig, isolation: Isolation, job: string, args: string[], extra: Record<string, string> = {}): ChildProcess {
  if (isolation === "kernel") {
    const [cmd, ...a] = wrap(c, job, ["/node", "/cad/mcad.mjs", ...args]);
    return spawn(cmd, a, { env: { ...ENV, MCAD_PREVIEW: "/job", MCAD_DONE_MARK: "1", ...extra }, stdio: ["ignore", "pipe", "pipe"], detached: true });
  }
  const tmp = path.join(job, "tmp");
  fs.mkdirSync(tmp, { recursive: true });
  return spawn(c.node, [c.cli, ...args], { cwd: job, env: { ...ENV, ...(process.platform === "win32" ? { SystemRoot: process.env.SystemRoot } : {}), HOME: tmp, USERPROFILE: tmp, TMPDIR: tmp, TEMP: tmp, TMP: tmp, MCAD_PREVIEW: job, MCAD_DONE_MARK: "1", ...extra }, stdio: ["ignore", "pipe", "pipe"], detached: process.platform !== "win32" });
}

/** ukončí úlohu i vše, co spustila */
export function killTree(p: ChildProcess): void {
  if (p.pid === undefined || p.exitCode !== null || p.signalCode !== null) return;
  try {
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(p.pid), "/t", "/f"]);
    else process.kill(-p.pid, "SIGKILL");
  } catch {
    p.kill("SIGKILL");
  }
}

/** paměť a čas procesoru úlohy i s potomky (Linux); null = nejde změřit */
export function usage(pid: number): { rssMB: number; cpuSec: number } | null {
  let list: string[];
  try {
    list = fs.readdirSync("/proc").filter((x) => /^\d+$/.test(x));
  } catch {
    return null;
  }
  const kids = new Map<number, number[]>();
  const of = new Map<number, { rss: number; cpu: number }>();
  for (const p of list) {
    try {
      const s = fs.readFileSync(`/proc/${p}/stat`, "utf8");
      const f = s.slice(s.lastIndexOf(")") + 2).split(" ");
      const parent = Number(f[1]);
      of.set(Number(p), { rss: Number(f[21]) * 4096, cpu: (Number(f[11]) + Number(f[12]) + Number(f[13]) + Number(f[14])) / 100 });
      kids.set(parent, [...(kids.get(parent) ?? []), Number(p)]);
    } catch {
      /* proces mezitím skončil */
    }
  }
  let rss = 0;
  let cpu = 0;
  const todo = [pid];
  while (todo.length) {
    const p = todo.pop()!;
    rss += of.get(p)?.rss ?? 0;
    cpu += of.get(p)?.cpu ?? 0;
    todo.push(...(kids.get(p) ?? []));
  }
  return { rssMB: rss / 1048576, cpuSec: cpu };
}
