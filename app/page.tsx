import type { Metadata } from "next";
import Landing from "./landing";
import { SITE_DESCRIPTION, SITE_NAME } from "./site";

const LANDING_TITLE = `${SITE_NAME} | Private 1000x perps on Elysium`;

export const metadata: Metadata = {
  title: {
    absolute: LANDING_TITLE,
  },
  description: SITE_DESCRIPTION,
  openGraph: {
    title: LANDING_TITLE,
    description: SITE_DESCRIPTION,
  },
  twitter: {
    title: LANDING_TITLE,
    description: SITE_DESCRIPTION,
  },
};

export default function Home() {
  return <Landing />;
}
