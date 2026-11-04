/**
 * Interruptores de producto (decisiones documentadas, no configuración secreta).
 *
 * PUBLIC_SIGNUP_ENABLED (2026-11-05): registro público cerrado. Las cuentas las
 * crea el superadmin (ADR-032). Para cerrarlo también en Supabase Auth: panel →
 * Authentication → Sign In / Providers → desactivar "Allow new users to sign up"
 * (la API administrativa del superadmin sigue funcionando).
 */
export const PUBLIC_SIGNUP_ENABLED = false;
