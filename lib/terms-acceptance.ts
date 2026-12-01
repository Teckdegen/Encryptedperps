export const TERMS_VERSION = "1";

const storageKey = (address: string) =>
  `mondaze:terms:${TERMS_VERSION}:${address.toLowerCase()}`;

export type TermsRecord = {
  address: string;
  signature: string;
  message: string;
  signedAt: string;
  version: string;
};

export function buildTermsMessage(address: string, signedAt: string) {
  return [
    "Mondaze Terms of Use",
    "",
    "I have read and agree to the Mondaze Terms and Conditions and Privacy Policy.",
    "I understand Mondaze is not a broker, does not custody assets, and that I can lose what I spend.",
    "I am signing with a wallet I control.",
    "",
    `Wallet: ${address}`,
    `Version: ${TERMS_VERSION}`,
    `Timestamp: ${signedAt}`,
  ].join("\n");
}

export function hasAcceptedTerms(address: string | undefined | null): boolean {
  if (!address || typeof window === "undefined") return false;
  try {
    return Boolean(window.localStorage.getItem(storageKey(address)));
  } catch {
    return false;
  }
}

export function saveTermsAcceptance(record: TermsRecord) {
  window.localStorage.setItem(storageKey(record.address), JSON.stringify(record));
}
