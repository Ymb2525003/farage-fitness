import { ResetPasswordCard } from "@/components/ResetPasswordCard";

export default async function ResetPasswordPage({
  searchParams
}: {
  searchParams: Promise<{ email?: string; token?: string }>;
}) {
  const params = await searchParams;

  return (
    <ResetPasswordCard
      email={typeof params.email === "string" ? params.email : ""}
      token={typeof params.token === "string" ? params.token : ""}
    />
  );
}
