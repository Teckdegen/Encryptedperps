import type { Metadata } from "next";
import ContactForm from "../contact-form";
import Note from "../note";

export const metadata: Metadata = {
  title: "Contact",
  description: "Reach Encrypted Finance by message, or on X and Telegram. Encrypted Finance does not hold your assets.",
};

export default function ContactPage() {
  return (
    <Note title="Contact">
      <p>
        Send a message below. Encrypted Finance is also on X and Telegram — those icons are at the bottom of the site. There is no
        separate support desk, and Encrypted Finance does not hold your assets. A trade is a transaction you sign in your own wallet.
      </p>
      <ContactForm />
    </Note>
  );
}
