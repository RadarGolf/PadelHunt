import { ClubShell } from "@/app/join/club-shell";

/** Club dashboard pages share the sign-up journey's look (the phone app's), not the player site's. */
export default function ManageLayout({ children }: { children: React.ReactNode }) {
  return <ClubShell>{children}</ClubShell>;
}
