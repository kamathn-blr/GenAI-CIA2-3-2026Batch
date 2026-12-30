import { requireAuthenticatedUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/**
 * Defense-in-depth layout boundary ensuring all routes under (protected)
 * require an active authenticated Supabase user.
 */
export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireAuthenticatedUser();
  return <>{children}</>;
}
