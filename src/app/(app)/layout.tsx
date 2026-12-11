import { AppShell, type NotificationItem } from "@/components/layout/app-shell";
import { getProfile, requireUser } from "@/server/auth";
import { getNotifications } from "@/server/db/notifications";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireUser();
  const profile = await getProfile();
  const notifications: NotificationItem[] = await getNotifications().catch(() => []);
  return (
    <AppShell
      user={{ name: profile.full_name || user.email || "User", email: user.email ?? "" }}
      companyName={profile.company_name}
      notifications={notifications}
    >
      {children}
    </AppShell>
  );
}
