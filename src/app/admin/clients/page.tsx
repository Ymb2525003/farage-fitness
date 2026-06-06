import { AdminClientsHub } from "@/components/admin/AdminClientsHub";
import { ProtectedRoute } from "@/components/ProtectedRoute";

export default function AdminClientsPage() {
  return (
    <ProtectedRoute role="admin">
      <AdminClientsHub />
    </ProtectedRoute>
  );
}
