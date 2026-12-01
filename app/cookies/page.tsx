import type { Metadata } from "next";
import Note from "../note";

export const metadata: Metadata = {
  title: "Cookies",
  description: "Encrypted Finance does not use advertising cookies. Browser storage is limited to what the site needs to load.",
};

export default function CookiesPage() {
  return (
    <Note title="Cookies">
      <p>Encrypted Finance does not use advertising cookies and does not run a tracking program.</p>
      <p>
        Your browser may store what it needs to load the site. That includes a short preference so the cookie banner does not
        appear on every visit after you accept. That storage is not sold and is not used to build a profile.
      </p>
      <p>
        See the{" "}
        <a href="/privacy" className="text-foreground underline decoration-white/25 underline-offset-2 hover:decoration-leaf">
          privacy policy
        </a>{" "}
        for how wallet activity and contact messages are treated.
      </p>
    </Note>
  );
}
