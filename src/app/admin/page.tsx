import { AdminOverview } from "@/components/admin/AdminOverview";
import { ProtectedRoute } from "@/components/ProtectedRoute";

export default function AdminPage() {
  return (
    <ProtectedRoute role="admin">
      <AdminOverview />
    </ProtectedRoute>
  );
}
