import { z } from "zod";

export const ORG_ROLES = ["owner", "editor", "viewer"] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

export const ROLE_LABELS: Record<OrgRole, string> = {
  owner: "Propietario",
  editor: "Editor",
  viewer: "Lector",
};

export const ROLE_DESCRIPTIONS: Record<OrgRole, string> = {
  owner: "Control total, incluida la gestión de miembros y la eliminación.",
  editor: "Edita eventos, invitados e invitaciones.",
  viewer: "Solo consulta.",
};

/** Identificador recibido del navegador (URL o formulario): solo se acepta un UUID. */
export const organizationIdSchema = z.uuid({ error: "Organización no válida." });

export const organizationNameSchema = z.preprocess(
  (value) => (typeof value === "string" ? value.trim().replace(/\s+/g, " ") : value),
  z
    .string({ error: "Escribe el nombre." })
    .min(2, { error: "Escribe al menos 2 caracteres." })
    .max(80, { error: "Usa como máximo 80 caracteres." }),
);

export const renameOrganizationSchema = z.object({
  organizationId: organizationIdSchema,
  name: organizationNameSchema,
});

export const createOrganizationSchema = z.object({
  name: organizationNameSchema,
});
