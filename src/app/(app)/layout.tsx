import { AppShell } from "@/components/layout/app-shell";
import { requireOwner } from "@/data/auth";

export default async function PrivateLayout({ children }: LayoutProps<"/">) {
  await requireOwner();
  return <AppShell>{children}</AppShell>;
}
