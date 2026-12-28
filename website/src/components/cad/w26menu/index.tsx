"use client";
/** Vlna 26, AU26-06: jediné napojení panelu Zakázka a předání a dialogu Díry na kružnici v cad-app.tsx. */
import type { CadDoc } from "@/cad/types";
import { BoltCircleDialog } from "./bolt-circle-dialog";
import { JobPanel } from "./job-panel";
import { setProjectOpen, useJobPanel } from "./store";
import { ProjectExportDialog, type RunText } from "../w28projekt/export-dialog";

export { withJobMenus, jobFileMenu } from "./ribbon-items";
export { openJobPanel, setProjectOpen, useJobPanel } from "./store";

export function JobMenuHost({ doc, run }: { doc: CadDoc; run: RunText }) {
  const s = useJobPanel();
  return (
    <>
      {s.tab && <JobPanel doc={doc} tab={s.tab} run={run} />}
      {s.bolt && <BoltCircleDialog run={run} />}
      {s.project && <ProjectExportDialog doc={doc} run={run} onClose={() => setProjectOpen(false)} />}
    </>
  );
}
