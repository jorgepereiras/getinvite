import { describe, expect, it } from "vitest";
import {
  MAX_VARIANT_BYTES,
  readImageInfo,
  sameAspect,
  sniffImageType,
  validateOriginalImage,
  verifyVariant,
} from "./image-file";

const le16 = (n: number) => [n & 0xff, (n >> 8) & 0xff];
const le24 = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff];
const le32 = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >>> 24) & 0xff];
const be16 = (n: number) => [(n >> 8) & 0xff, n & 0xff];
const be32 = (n: number) => [(n >>> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
const str = (s: string) => [...s].map((c) => c.charCodeAt(0));

function riff(chunk: number[]): Uint8Array {
  const body = [...str("WEBP"), ...chunk];
  return new Uint8Array([...str("RIFF"), ...le32(body.length), ...body]);
}
/** WebP con pérdida (VP8): cabecera de fotograma clave con dimensiones. */
const vp8 = (w: number, h: number) =>
  riff([...str("VP8 "), ...le32(10), 0, 0, 0 /* frame tag */, 0x9d, 0x01, 0x2a, ...le16(w), ...le16(h)]);
/** WebP sin pérdida (VP8L) 1×1 real. */
const VP8L_1x1 = new Uint8Array([82, 73, 70, 70, 26, 0, 0, 0, 87, 69, 66, 80, 86, 80, 56, 76, 13, 0, 0, 0, 47, 0, 0, 0, 16, 7, 16, 17, 17, 136, 136, 254, 7, 0]);
const vp8x = (w: number, h: number) => riff([...str("VP8X"), ...le32(10), 0, 0, 0, 0, ...le24(w - 1), ...le24(h - 1)]);
const png = (w: number, h: number) =>
  new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...be32(13), ...str("IHDR"), ...be32(w), ...be32(h), 8, 6, 0, 0, 0]);
const jpeg = (w: number, h: number) =>
  new Uint8Array([
    0xff, 0xd8,
    0xff, 0xe0, ...be16(16), ...str("JFIF"), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0,
    0xff, 0xc0, ...be16(17), 8, ...be16(h), ...be16(w), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1,
    0xff, 0xd9,
  ]);

describe("firma y dimensiones reales", () => {
  it("detecta JPEG, PNG y WebP por sus bytes", () => {
    expect(sniffImageType(jpeg(10, 10))).toBe("jpeg");
    expect(sniffImageType(png(10, 10))).toBe("png");
    expect(sniffImageType(VP8L_1x1)).toBe("webp");
    expect(sniffImageType(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toBeNull();
    expect(sniffImageType(new TextEncoder().encode("GIF89a"))).toBeNull();
  });

  it("lee dimensiones de VP8, VP8L, VP8X, PNG y JPEG", () => {
    expect(readImageInfo(vp8(1600, 1067))).toEqual({ kind: "webp", width: 1600, height: 1067 });
    expect(readImageInfo(VP8L_1x1)).toEqual({ kind: "webp", width: 1, height: 1 });
    expect(readImageInfo(vp8x(800, 1200))).toEqual({ kind: "webp", width: 800, height: 1200 });
    expect(readImageInfo(png(4000, 3000))).toEqual({ kind: "png", width: 4000, height: 3000 });
    expect(readImageInfo(jpeg(1600, 900))).toEqual({ kind: "jpeg", width: 1600, height: 900 });
  });
});

describe("archivo original (navegador)", () => {
  it("acepta cuando extensión, tipo y firma coinciden", () => {
    expect(validateOriginalImage({ name: "Boda.JPG", type: "image/jpeg", size: 1000 }, jpeg(10, 10))).toEqual({ ok: true, kind: "jpeg" });
    expect(validateOriginalImage({ name: "a.png", type: "", size: 1000 }, png(10, 10))).toEqual({ ok: true, kind: "png" });
  });

  it("rechaza extensión o tipo que no coinciden con la firma", () => {
    expect(validateOriginalImage({ name: "foto.png", type: "image/png", size: 1000 }, jpeg(10, 10)).ok).toBe(false);
    expect(validateOriginalImage({ name: "foto.jpg", type: "image/png", size: 1000 }, jpeg(10, 10)).ok).toBe(false);
    expect(validateOriginalImage({ name: "foto", type: "image/jpeg", size: 1000 }, jpeg(10, 10)).ok).toBe(false);
    expect(validateOriginalImage({ name: "x.jpg", type: "image/jpeg", size: 1000 }, new TextEncoder().encode("<?php echo 1;")).ok).toBe(false);
  });

  it("rechaza archivos vacíos, de más de 20 MB o de más de 40 MP", () => {
    expect(validateOriginalImage({ name: "a.jpg", type: "image/jpeg", size: 0 }, jpeg(10, 10)).ok).toBe(false);
    expect(validateOriginalImage({ name: "a.jpg", type: "image/jpeg", size: 21 * 1024 * 1024 }, jpeg(10, 10)).ok).toBe(false);
    expect(validateOriginalImage({ name: "a.png", type: "image/png", size: 1000 }, png(8000, 6000)).ok).toBe(false);
  });
});

describe("variantes subidas (servidor)", () => {
  it("verifica formato, lado mayor e integridad RIFF", () => {
    expect(verifyVariant(vp8(1600, 1067), "webp", 1600)).toEqual({ width: 1600, height: 1067 });
    expect(verifyVariant(vp8(1601, 1067), "webp", 1600)).toBeNull();
    expect(verifyVariant(vp8(1600, 1067), "jpeg", 1600)).toBeNull();
    expect(verifyVariant(jpeg(800, 533), "jpeg", 800)).toEqual({ width: 800, height: 533 });
    expect(verifyVariant(png(100, 100) as Uint8Array, "webp", 1600)).toBeNull();
    const truncated = vp8(100, 100).slice(0, -1);
    expect(verifyVariant(truncated, "webp", 1600)).toBeNull();
  });

  it("rechaza variantes de más de 2 MB", () => {
    const big = new Uint8Array(MAX_VARIANT_BYTES + 1);
    big.set(jpeg(10, 10));
    expect(verifyVariant(big, "jpeg", 1600)).toBeNull();
  });

  it("las dos variantes conservan la proporción", () => {
    expect(sameAspect({ width: 1600, height: 1067 }, { width: 800, height: 534 })).toBe(true);
    expect(sameAspect({ width: 1, height: 1 }, { width: 1, height: 1 })).toBe(true);
    expect(sameAspect({ width: 1600, height: 1067 }, { width: 800, height: 800 })).toBe(false);
  });
});
