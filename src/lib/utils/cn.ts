/**
 * Une nombres de clase descartando valores vacíos.
 * Sin dependencias (clsx/tailwind-merge no se justifican todavía):
 * los componentes evitan clases en conflicto por diseño.
 */
export function cn(
  ...classes: Array<string | false | null | undefined>
): string {
  return classes.filter(Boolean).join(" ");
}
