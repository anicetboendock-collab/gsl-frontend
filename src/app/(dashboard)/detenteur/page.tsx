import { HolderOverview } from "@/components/technologies/holder-overview";
import { WelcomePanel } from "@/components/dashboard/welcome-panel";
import { ToolsPanel } from "@/components/dashboard/tools-panel";

export default function DetenteurPage() {
  return (
    <div className="min-w-0 space-y-6">
      <WelcomePanel space="detenteur" />
      <HolderOverview />
      <ToolsPanel space="detenteur" />
    </div>
  );
}
