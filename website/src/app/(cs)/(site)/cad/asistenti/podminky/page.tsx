import { CadRemoteTermsView, cadRemoteTermsMeta } from "@/views/cad-remote";

export const metadata = cadRemoteTermsMeta("cs");

export default function Page() {
  return <CadRemoteTermsView locale="cs" />;
}
