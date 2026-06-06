import { ProtectedRoute } from "@/components/ProtectedRoute";
import { ClientDashboard } from "@/components/dashboard/ClientDashboard";

export default function DashboardPage() {
  return (
    <ProtectedRoute role="client">
      <ClientDashboard />
    </ProtectedRoute>
  );
}
