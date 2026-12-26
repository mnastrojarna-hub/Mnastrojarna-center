import type { Metadata } from "next";
import { CadIssueForm } from "@/components/cad-issue-form";

export const metadata: Metadata = {
  title: "Nahlásit problém v Mnástrojárna CAD",
  robots: { index: false, follow: true },
};

export default function Page() {
  return <CadIssueForm />;
}
