import { CadOverviewView, cadOverviewMeta } from "@/views/cad-overview";

export const metadata = cadOverviewMeta("en");

export default function Page() {
  return <CadOverviewView locale="en" />;
}
