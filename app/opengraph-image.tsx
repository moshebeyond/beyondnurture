import { ImageResponse } from "next/og";

export const alt = "Nurtche: care, close to home in New York City";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OgImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 80, background: "#0B4F40", color: "#fff" }}>
        <div style={{ fontSize: 120, fontWeight: 700 }}>Nurtche</div>
        <div style={{ fontSize: 52, marginTop: 20, color: "#F2A641" }}>Care, close to home</div>
        <div style={{ fontSize: 34, marginTop: 28, opacity: 0.9 }}>Senior assistance · Babysitting · Pet sitting · Housekeeping in New York City</div>
      </div>
    ),
    size,
  );
}
