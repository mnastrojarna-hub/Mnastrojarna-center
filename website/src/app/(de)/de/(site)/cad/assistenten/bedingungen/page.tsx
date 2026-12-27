import { CadRemoteTermsView, cadRemoteTermsMeta } from "@/views/cad-remote";

export const metadata = cadRemoteTermsMeta("de");

export default function Page() {
  return <CadRemoteTermsView locale="de" />;
}
