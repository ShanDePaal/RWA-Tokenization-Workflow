import HackerDashboard from "@/components/HackerDashboard";

// Standalone, view-only Build Room — opened in its own window from the dashboard.
// Pure live feed: run controls live on the Pipeline tab in the main window.
export default function BuildRoomPage() {
  return (
    <main className="min-h-screen bg-bg px-6 py-6">
      <HackerDashboard viewOnly />
    </main>
  );
}
