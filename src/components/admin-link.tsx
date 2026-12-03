import Link from "next/link";
import { getStaffRoles, getUserId } from "@/lib/auth";

/** A link to the staff area, shown only to signed-in staff. The admin pages still check on the server. */
export async function AdminLink({ className }: { className?: string }) {
  const userId = await getUserId();
  if (!userId) return null;
  const roles = await getStaffRoles(userId);
  if (!roles.length) return null;
  return (
    <Link href="/admin" className={className}>
      Admin
    </Link>
  );
}
