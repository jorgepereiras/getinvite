import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DEMO_INVITATIONS, DEMO_NOTICE } from "@/templates/demo/demo-content";
import { templateFontClassName } from "@/templates/fonts";
import { getTemplate, TEMPLATES, type TemplateId } from "@/templates/registry";
import { InvitationRenderer } from "@/templates/renderer/invitation-renderer";
import { buildInvitationModel } from "@/templates/schema/invitation";

/** Demostraciones estáticas (prerenderizadas): no leen Supabase ni datos reales. */
export function generateStaticParams() {
  return TEMPLATES.map((template) => ({ templateId: template.id }));
}

export async function generateMetadata({ params }: PageProps<"/plantillas/[templateId]">): Promise<Metadata> {
  const { templateId } = await params;
  const template = getTemplate(templateId);
  return {
    title: template ? `Plantilla ${template.name}` : "Plantilla",
    description: template?.tagline,
    robots: { index: false, follow: true },
  };
}

export default async function TemplateDemoPage({ params }: PageProps<"/plantillas/[templateId]">) {
  const { templateId } = await params;
  const template = getTemplate(templateId);
  if (!template) notFound();

  const model = buildInvitationModel(DEMO_INVITATIONS[template.id as TemplateId]);

  return (
    <InvitationRenderer
      model={model}
      mode="demo"
      mediaBaseUrl=""
      now={null}
      fontClassName={templateFontClassName(template)}
      banner={
        <div role="note" className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 bg-ink px-4 py-3 text-body-sm text-white">
          <span>
            <strong>{DEMO_NOTICE}</strong> · Plantilla {template.name} v{template.version}
          </span>
          <Link href="/plantillas" className="font-semibold underline underline-offset-4">
            Ver todas las plantillas
          </Link>
        </div>
      }
    />
  );
}
