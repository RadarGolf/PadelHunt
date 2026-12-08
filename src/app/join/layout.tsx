import { ClubShell } from "./club-shell";

/** The club sign-up journey: the app's black look, no player tab bar. */
export default function JoinLayout({ children }: LayoutProps<"/join">) {
  return <ClubShell>{children}</ClubShell>;
}
