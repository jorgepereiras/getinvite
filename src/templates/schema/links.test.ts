import { describe, expect, it } from "vitest";
import { canonicalVideoUrl, parseHashtag, parseInstagramUser, parseVideoUrl, videoEmbedUrl } from "./links";

const ID = "dQw4w9WgXcQ";

describe("video", () => {
  it.each([
    `https://www.youtube.com/watch?v=${ID}&t=30s`,
    `https://youtu.be/${ID}?si=abc`,
    `m.youtube.com/watch?v=${ID}`,
    `https://www.youtube.com/embed/${ID}`,
    `https://www.youtube.com/live/${ID}`,
  ])("reconoce %s", (url) => {
    expect(parseVideoUrl(url)).toEqual({ provider: "youtube", id: ID, vertical: false });
  });

  it("distingue los Shorts y los videos de Vimeo con clave", () => {
    expect(parseVideoUrl(`https://youtube.com/shorts/${ID}`)).toMatchObject({ vertical: true });
    expect(parseVideoUrl("https://vimeo.com/123456789")).toEqual({ provider: "vimeo", id: "123456789", vertical: false });
    expect(parseVideoUrl("https://vimeo.com/123456789/abcdef1234")).toMatchObject({ hash: "abcdef1234" });
    expect(parseVideoUrl("https://vimeo.com/channels/staffpicks/123456789")).toMatchObject({ id: "123456789" });
  });

  it.each([
    "",
    "hola",
    "https://evil.example/watch?v=" + ID,
    "https://youtube.com.evil.example/watch?v=" + ID,
    "https://www.youtube.com/@canal",
    "https://www.youtube.com/watch?v=corto",
    "javascript:alert(1)",
    `https://www.youtube.com/watch?v=${ID.slice(0, 10)}"`,
    "https://vimeo.com/acerca",
  ])("rechaza %s", (url) => {
    expect(parseVideoUrl(url)).toBeNull();
  });

  it("la forma guardada se vuelve a leer igual y el reproductor usa solo dominios autorizados", () => {
    for (const url of [`https://youtu.be/${ID}`, `https://youtube.com/shorts/${ID}`, "https://vimeo.com/123456789/abcdef1234"]) {
      const video = parseVideoUrl(url)!;
      expect(parseVideoUrl(canonicalVideoUrl(video))).toEqual(video);
      expect(["www.youtube-nocookie.com", "player.vimeo.com"]).toContain(new URL(videoEmbedUrl(video)).hostname);
    }
  });
});

describe("Instagram y hashtag", () => {
  it("acepta usuario, @usuario y enlace del perfil", () => {
    for (const value of ["ana.y.luis", "@Ana.y.Luis", "https://www.instagram.com/ana.y.luis/?hl=es", "instagram.com/ana.y.luis"]) {
      expect(parseInstagramUser(value)).toBe("ana.y.luis");
    }
  });
  it("rechaza publicaciones, otros sitios y caracteres no válidos", () => {
    for (const value of ["", "https://www.instagram.com/p/ABC123/", "https://evil.example/instagram.com", "ana luis", ".ana", "ana/../x", "a".repeat(31)]) {
      expect(parseInstagramUser(value)).toBeNull();
    }
  });
  it("normaliza el hashtag", () => {
    expect(parseHashtag("#BodaAnaYLuis")).toBe("BodaAnaYLuis");
    expect(parseHashtag("# Boda de Íñigo 2027")).toBe("BodadeÍñigo2027");
    for (const value of ["", "#", "#2027", "#boda!", "<b>"]) expect(parseHashtag(value)).toBeNull();
  });
});
