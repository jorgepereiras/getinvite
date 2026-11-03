/**
 * ⚠️ MARCADOR TEMPORAL — este archivo se GENERA con `npm run db:types`.
 *
 * Hasta que exista el proyecto Supabase y se apliquen las migraciones de
 * supabase/migrations/, se declara un esquema vacío con la forma que produce
 * `supabase gen types typescript`, para que los clientes ya estén tipados.
 * No editar a mano: al generarlo se reemplaza por completo (ADR-024).
 */
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
