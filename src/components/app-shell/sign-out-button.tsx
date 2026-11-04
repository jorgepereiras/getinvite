import { cn } from "@/lib/utils/cn";
import { LogOutIcon } from "@/components/ui/icons";

/** Cierre de sesión por POST (funciona sin JavaScript). */
export function SignOutButton({ className }: { className?: string }) {
  return (
    <form action="/auth/signout" method="post" className={className}>
      <button
        type="submit"
        className={cn(
          "flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-body font-medium text-ink-muted transition-colors hover:bg-surface-sunken hover:text-ink",
        )}
      >
        <LogOutIcon />
        Cerrar sesión
      </button>
    </form>
  );
}
