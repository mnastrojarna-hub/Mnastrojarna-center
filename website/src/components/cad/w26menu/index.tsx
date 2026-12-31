"use client";
/** Vlna 26, AU26-06: jediné napojení panelu Zakázka a předání a dialogu Díry na kružnici v cad-app.tsx. */
import type { CadDoc } from "@/cad/types";
import { mainAxisOf } from "@/cad/w28klikani/axis-default";
import { BoltCircleDialog } from "./bolt-circle-dialog";
import { JobPanel } from "./job-panel";
import type { ProjectTabs } from "@/cad/w28projekt/whole";
import { setProjectOpen, useJobPanel } from "./store";
import type { RunText } from "../w28projekt/export-dialog";
import { lazyPanel } from "../lazy-panel";

const ProjectExportDialog = lazyPanel("project-export", () => import("../w28projekt/export-dialog").then((m) => m.ProjectExportDialog));

export { withJobMenus, jobFileMenu } from "./ribbon-items";
export { openJobPanel, setProjectOpen, useJobPanel } from "./store";

export function JobMenuHost({ doc, tabs, run }: { doc: CadDoc; tabs?: ProjectTabs; run: RunText }) {
  const s = useJobPanel();
  return (
    <>
      {s.tab && <JobPanel doc={doc} tab={s.tab} run={run} />}
      {s.bolt && <BoltCircleDialog run={run} axis={mainAxisOf(doc)} />}
      {s.project && <ProjectExportDialog doc={doc} tabs={tabs} run={run} onClose={() => setProjectOpen(false)} />}
    </>
  );
}
