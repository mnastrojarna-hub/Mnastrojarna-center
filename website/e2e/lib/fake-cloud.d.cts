type FakeFile = { set: string; size: number; held: number; data: Buffer | null };
type FakeState = { maxTotal: number; maxSet: number; savesPerDay: number; monthDownload: number; reason: string | null; missing: boolean; delay: number; port?: number };
export function fakeCloud(o?: Partial<FakeState>): Promise<{
  url: string;
  st: FakeState;
  sets: Map<string, { exp: number; days: number; ready: boolean }>;
  files: Map<string, FakeFile>;
  log: { method: string; path: string; bytes: number }[];
  seen: Buffer[];
  sweep(): void;
  stored(): number;
  close(): Promise<void>;
}>;
