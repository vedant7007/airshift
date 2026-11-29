import { ImageResponse } from "next/og";

export const alt = "AirShift: know when the air is safe to step out";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const BANDS = ["#3f9b88", "#9ab65a", "#e1ae3c", "#dc7638", "#b03a3a", "#5a2a4e"];
/** A smog day's shape: dirty night and morning, a clean afternoon dip. */
const BARS = [
  210, 230, 240, 235, 220, 205, 196, 180, 150, 120, 98, 86, 80, 78, 82, 95, 120, 160, 200, 230, 250,
  256, 240, 225,
];

const colourFor = (value: number): string => {
  const limits = [30, 60, 90, 120, 250];
  const index = limits.findIndex((limit) => value <= limit);
  return BANDS[index === -1 ? BANDS.length - 1 : index] ?? "#5a2a4e";
};

/** The share card: the promise, and a smog day with its clean afternoon window. */
export default function OpengraphImage(): ImageResponse {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: "#f3f4f1",
        padding: "64px 72px",
        color: "#111513",
      }}
    >
      <div
        style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 40, fontWeight: 700 }}
      >
        <div
          style={{
            width: 64,
            height: 64,
            borderRadius: 16,
            background: "#0d5c4f",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#9fe0cf",
            fontSize: 40,
          }}
        >
          ≈
        </div>
        AirShift
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.05, letterSpacing: -2 }}>
          Know when the air is safe to step out.
        </div>
        <div style={{ fontSize: 32, color: "#535b56" }}>
          Hourly smog forecast · a cleaner plan for your family · AI explanations
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 140 }}>
        {BARS.map((value, hour) => (
          <div
            key={hour}
            style={{
              flex: 1,
              height: `${String(Math.round((value / 260) * 100))}%`,
              background: colourFor(value),
              borderRadius: "6px 6px 0 0",
            }}
          />
        ))}
      </div>
    </div>,
    size,
  );
}
