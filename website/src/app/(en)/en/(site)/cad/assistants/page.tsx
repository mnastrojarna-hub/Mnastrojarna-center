import { CadAssistantsView, cadAssistantsMeta } from "@/views/cad-assistants";

export const metadata = cadAssistantsMeta("en");

export default function Page() {
  return <CadAssistantsView locale="en" />;
}
