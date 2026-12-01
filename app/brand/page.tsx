import type { Metadata } from "next";
import Note from "../note";

export const metadata: Metadata = {
  title: "Brand Kit",
  description: "Encrypted Finance wordmark, charcoal, paper, mist, and stone. General Sans body, Bodoni figures.",
};

const SWATCHES = [
  { name: "Charcoal", value: "#222222" },
  { name: "Paper", value: "#f5f2ee" },
  { name: "Mist", value: "#b8b2ac" },
  { name: "Stone", value: "#e3deda" },
];

export default function BrandPage() {
  return (
    <Note title="Brand Kit">
      <p>The wordmark is the word Encrypted Finance. Use it in the brand colors below. Do not redraw it, and do not substitute a letter tile.</p>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {SWATCHES.map((swatch) => (
          <li key={swatch.name} className="overflow-hidden rounded-xl border border-white/15">
            <div className="h-16" style={{ background: swatch.value }} aria-hidden />
            <p className="px-3 py-2 text-[13px] text-foreground">
              {swatch.name}
              <span className="mt-0.5 block text-mist">{swatch.value}</span>
            </p>
          </li>
        ))}
      </ul>
      <p>Body text is General Sans. The large figures and the institution title are Bodoni.</p>
    </Note>
  );
}
