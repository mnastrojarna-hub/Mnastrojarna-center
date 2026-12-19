import { CadOverviewView, cadOverviewMeta } from "@/views/cad-overview";

export const metadata = cadOverviewMeta("cs");

export default function Page() {
  return <CadOverviewView locale="cs" />;
}
