import { describe, expect, it } from "vitest";
import { rasterize } from "../../test/decode";
import { decodeQrPixels, describeQrContent } from "./input";
import { generateQRCode } from "./index";

const WIFI = "WIFI:T:WPA;S:Café\\;Guest;P:p@ss\\,word;H:true;;";
const VCARD = "BEGIN:VCARD\nVERSION:3.0\nFN:Ada Lovelace\nN:Lovelace;Ada;;;\nTEL:+441234567890\nEND:VCARD";

describe("QR input decoding", () => {
  it.each([
    ["https://example.com/Path/To/Page?Token=AbC", 480],
    [WIFI, 480],
    [VCARD, 640],
    ["Héllo wörld – こんにちは ✓", 480],
  ])("reads %s from pixels", async (text, width) => {
    const qr = await generateQRCode({ data: text, errorCorrection: "H", dot: { shape: "square", color: "#000000" }, export: { background: { type: "colored", color: "#ffffff" }, margin: 4 } });
    const raster = rasterize(qr.svg, width);
    expect(decodeQrPixels(raster)).toBe(text);
  });

  it("reads an inverted QR image", async () => {
    const qr = await generateQRCode({
      data: WIFI,
      errorCorrection: "H",
      dot: { shape: "square", color: "#f8fafc" },
      export: { background: { type: "colored", color: "#111827" }, margin: 4 },
    });
    const raster = rasterize(qr.svg, 480);
    expect(decodeQrPixels(raster)).toBe(WIFI);
  });

  it("returns null for a non-QR image", () => {
    expect(decodeQrPixels({ data: new Uint8ClampedArray(64 * 64 * 4).fill(255), width: 64, height: 64 })).toBeNull();
  });
});

describe("QR payload descriptions", () => {
  it("describes Wi-Fi payloads including escaped characters", () => {
    expect(describeQrContent(WIFI)).toBe("Wi-Fi network “Café;Guest”");
    expect(describeQrContent("WIFI:S:Home;T:WPA;P:secret;;")).toBe("Wi-Fi network “Home”");
  });

  it("describes vCards, links and common URI schemes", () => {
    expect(describeQrContent(VCARD)).toBe("Contact card “Ada Lovelace”");
    expect(describeQrContent("mailto:ada@example.com?subject=Hi")).toBe("Email to ada@example.com");
    expect(describeQrContent("tel:+441234567890")).toBe("Phone number +441234567890");
    expect(describeQrContent("SMSTO:+441234567890:Hello")).toBe("Text message to +441234567890");
    expect(describeQrContent("geo:51.5074,-0.1278")).toBe("Location 51.5074, -0.1278");
    expect(describeQrContent("https://www.example.com/path")).toBe("Link example.com");
    expect(describeQrContent("otpauth://totp/Example:alice?secret=ABC")).toBe("Authenticator code");
    expect(describeQrContent("just some text")).toBe("Text");
  });
});
