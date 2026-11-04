import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { createClientAccount } from "@/features/platform-admin/actions";
import { CreateClientForm } from "@/features/platform-admin/components/client-forms";
import { PageTitle } from "@/features/platform-admin/components/ui";
import { requirePlatformAdmin } from "@/lib/auth/platform";

export const metadata: Metadata = { title: "Nuevo cliente" };

/** Alta de cliente con su evento (ADR-032): el superadmin no queda como miembro. */
export default function NewClientPage() {
  return (
    <>
      <Link href="/admin/organizations" className="self-start text-body-sm font-semibold text-primary underline-offset-4 hover:underline">
        ← Organizaciones
      </Link>
      <PageTitle
        title="Nuevo cliente"
        subtitle="Crea su cuenta y su evento. Te daremos un usuario y una contraseña temporal para entregarle; al entrar, deberá crear la suya."
      />
      <Suspense fallback={<Skeleton className="h-[32rem] w-full" />}>
        <Form />
      </Suspense>
    </>
  );
}

async function Form() {
  await requirePlatformAdmin();
  return (
    <div className="max-w-3xl rounded-lg border border-line bg-surface p-5 sm:p-6">
      <CreateClientForm action={createClientAccount} />
    </div>
  );
}
