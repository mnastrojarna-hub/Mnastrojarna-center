import { CadOverviewView, cadOverviewMeta } from "@/views/cad-overview";

export const metadata = cadOverviewMeta("de");

export default function Page() {
  return <CadOverviewView locale="de" />;
}
