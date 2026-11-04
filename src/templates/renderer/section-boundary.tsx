"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";

/**
 * Aísla cada sección: si una falla al renderizar, se omite y el resto de la
 * invitación se muestra con normalidad (además de la validación previa del JSON).
 */
export class SectionBoundary extends Component<
  { sectionType: string; children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "invitation_section_render_failed",
        section: this.props.sectionType,
        message: error instanceof Error ? error.message : String(error),
        stack: info.componentStack?.split("\n").slice(0, 3).join(" "),
      }),
    );
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}
