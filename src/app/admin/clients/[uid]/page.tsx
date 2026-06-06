import { AdminClientDetails } from "@/components/admin/AdminClientDetails";
import { ProtectedRoute } from "@/components/ProtectedRoute";

export default async function AdminClientDetailsPage({
  params
}: {
  params: Promise<{ uid: string }>;
}) {
  const { uid } = await params;

  return (
    <ProtectedRoute role="admin">
      <AdminClientDetails clientId={uid} />
    </ProtectedRoute>
  );
}
