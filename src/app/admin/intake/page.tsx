import { AdminIntakeRequestPage } from "@/components/admin/AdminIntakeRequestPage";
import { ProtectedRoute } from "@/components/ProtectedRoute";

export default function AdminIntakePage() {
  return (
    <ProtectedRoute role="admin">
      <AdminIntakeRequestPage />
    </ProtectedRoute>
  );
}
