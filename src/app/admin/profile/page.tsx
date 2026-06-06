import { AdminProfile } from "@/components/admin/AdminProfile";
import { ProtectedRoute } from "@/components/ProtectedRoute";

export default function AdminProfilePage() {
  return (
    <ProtectedRoute role="admin">
      <AdminProfile />
    </ProtectedRoute>
  );
}
