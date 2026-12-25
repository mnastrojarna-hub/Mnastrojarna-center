"use client";
/** Vlna 26, AU26-06: jediné napojení panelu Zakázka a předání a dialogu Díry na kružnici v cad-app.tsx. */
import type { CadDoc } from "@/cad/types";
import { BoltCircleDialog } from "./bolt-circle-dialog";
import { JobPanel } from "./job-panel";
import { useJobPanel } from "./store";

export { withJobMenus, jobFileMenu } from "./ribbon-items";
export { openJobPanel, useJobPanel } from "./store";

export function JobMenuHost({ doc, run }: { doc: CadDoc; run: (text: string) => Promise<string> }) {
  const s = useJobPanel();
  return (
    <>
      {s.tab && <JobPanel doc={doc} tab={s.tab} run={run} />}
      {s.bolt && <BoltCircleDialog run={run} />}
    </>
  );
}
