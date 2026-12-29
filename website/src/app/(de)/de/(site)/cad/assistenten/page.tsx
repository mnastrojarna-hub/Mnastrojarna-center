import { CadAssistantsView, cadAssistantsMeta } from "@/views/cad-assistants";

export const metadata = cadAssistantsMeta("de");

export default function Page() {
  return <CadAssistantsView locale="de" />;
}
