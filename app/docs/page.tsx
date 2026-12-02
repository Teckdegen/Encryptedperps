import { permanentRedirect } from "next/navigation";

/** The docs live in the whitepaper. */
export default function DocsPage() {
  permanentRedirect("/whitepaper");
}
