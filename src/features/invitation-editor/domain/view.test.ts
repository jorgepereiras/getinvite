import { describe, expect, it } from "vitest";
import { type EditorView, parseView, viewQuery } from "./view";

const parse = (query: string) => parseView(new URLSearchParams(query));

describe("vista del editor en la URL", () => {
  it("ida y vuelta", () => {
    const views: EditorView[] = [
      { mode: "content", section: null },
      { mode: "content", section: "dress_code" },
      { mode: "design" },
      { mode: "settings", setting: null },
      { mode: "settings", setting: "confirmaciones" },
    ];
    for (const view of views) expect(parse(viewQuery(view))).toEqual(view);
  });
  it("un valor desconocido muestra la lista de contenido", () => {
    for (const query of ["parte=otra", "ajuste=x", "vista=y", ""]) expect(parse(query)).toEqual({ mode: "content", section: null });
  });
});
