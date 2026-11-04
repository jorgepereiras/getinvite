import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEMO_INVITATIONS } from "../demo/demo-content";
import { buildInvitationModel } from "../schema/invitation";
import { InvitationRenderer } from "./invitation-renderer";

function render(payload: unknown, now: number | null = Date.UTC(2027, 0, 1)) {
  const model = buildInvitationModel(payload);
  return renderToStaticMarkup(
    <InvitationRenderer model={model} mode="public" mediaBaseUrl="https://cdn.example/" now={now} />,
  );
}

describe("InvitationRenderer", () => {
  it.each(Object.keys(DEMO_INVITATIONS) as (keyof typeof DEMO_INVITATIONS)[])(
    "renderiza la demostración %s completa",
    (id) => {
      const html = render(DEMO_INVITATIONS[id]);
      expect(html).toContain(`data-template="${id}"`);
      expect(html).toContain('id="portada"');
      expect(html).toContain("Invitación creada con getinvite");
      expect(html).toContain("--inv-accent");
    },
  );

  it("una configuración inválida NO rompe la invitación: el resto se muestra", () => {
    const payload = structuredClone(DEMO_INVITATIONS.romantic);
    // Sección de programa con configuración corrupta y anfitriones con tipo incorrecto
    payload.sections = payload.sections.map((section) => {
      const s = section as { type: string; config: unknown };
      if (s.type === "couple_or_host") return { ...s, config: { items: [{ names: { $evil: true } }] } };
      if (s.type === "dress_code") return { ...s, schemaVersion: 42 };
      return section;
    });
    const html = render(payload);
    expect(html).not.toContain("Padres de la novia"); // sección inválida omitida
    expect(html).not.toContain("Código de vestimenta");
    expect(html).toContain("Ana &amp; Diego"); // portada intacta
    expect(html).toContain("Ceremonia religiosa"); // programa intacto
    expect(html).toContain("Gracias por ser parte de nuestra historia."); // cierre intacto
  });

  it("el contenido nunca se interpreta como HTML ni ejecuta código", () => {
    const payload = structuredClone(DEMO_INVITATIONS.romantic);
    payload.sections = payload.sections.map((section) => {
      const s = section as { type: string; config: Record<string, unknown> };
      if (s.type === "hero") return { ...s, config: { title: '<script>alert("x")</script>', phrase: '<img src=x onerror="alert(1)">' } };
      return section;
    });
    const html = render(payload);
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;script&gt;");
  });

  it("muestra la confirmación cerrada después de la fecha límite (según la hora de la petición)", () => {
    const after = render(DEMO_INVITATIONS.romantic, Date.UTC(2027, 5, 1));
    const before = render(DEMO_INVITATIONS.romantic, Date.UTC(2027, 0, 1));
    expect(after).toContain("El periodo de confirmación terminó");
    expect(before).toContain("Confirma antes del");
  });

  it("omite secciones sin contenido (galería sin fotos, regalos vacíos)", () => {
    const payload = structuredClone(DEMO_INVITATIONS.elegant);
    const html = render(payload);
    expect(html).not.toContain('id="seccion-gallery"');
  });

  it("solo muestra la navegación flotante hacia secciones presentes", () => {
    const html = render(DEMO_INVITATIONS.celebration);
    expect(html).toContain('href="#seccion-schedule"');
    expect(html).toContain('href="#seccion-rsvp"');
  });
});
