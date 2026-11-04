import type { Metadata } from "next";
import { type ReactNode, Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { AdminShell } from "@/features/platform-admin/components/admin-shell";
import { requirePlatformAdmin } from "@/lib/auth/platform";

export const metadata: Metadata = {
  title: { template: "%s · Administración · getinvite", default: "Administración" },
  robots: { index: false },
};

/**
 * Panel de plataforma (ADR-032). El layout no es una barrera por sí solo:
 * cada consulta exige superadmin + MFA en la base.
 */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense fallback={<Skeleton className="m-6 h-[40rem]" />}>
      <Guard>{children}</Guard>
    </Suspense>
  );
}

async function Guard({ children }: { children: ReactNode }) {
  const user = await requirePlatformAdmin();
  return <AdminShell email={user.email}>{children}</AdminShell>;
}
