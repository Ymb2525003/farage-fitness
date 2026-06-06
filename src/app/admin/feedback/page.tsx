import { AdminFeedbackHub } from "@/components/admin/AdminFeedbackHub";
import { ProtectedRoute } from "@/components/ProtectedRoute";

export default function AdminFeedbackPage() {
  return (
    <ProtectedRoute role="admin">
      <AdminFeedbackHub />
    </ProtectedRoute>
  );
}
