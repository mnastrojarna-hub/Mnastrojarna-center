import { CadAssistantsView, cadAssistantsMeta } from "@/views/cad-assistants";

export const metadata = cadAssistantsMeta("cs");

export default function Page() {
  return <CadAssistantsView locale="cs" />;
}
