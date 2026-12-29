import { CadRemoteTermsView, cadRemoteTermsMeta } from "@/views/cad-remote";

export const metadata = cadRemoteTermsMeta("en");

export default function Page() {
  return <CadRemoteTermsView locale="en" />;
}
