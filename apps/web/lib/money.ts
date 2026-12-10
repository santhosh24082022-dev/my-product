import { CURRENCY } from "@repo/config";

const fmt = new Intl.NumberFormat(CURRENCY.locale, { style: "currency", currency: CURRENCY.code });
const FACTOR = 10 ** CURRENCY.fractionDigits;

/** 129900 → "₹1,299.00" */
export const formatPrice = (minor: number) => fmt.format(minor / FACTOR);
/** "1299.5" → 129950; null when it isn't a valid amount. */
export function toMinor(text: string): number | null {
  const n = Number(text.trim());
  return text.trim() !== "" && Number.isFinite(n) && n >= 0 ? Math.round(n * FACTOR) : null;
}
/** 129900 → "1299.00" (for inputs) */
export const fromMinor = (minor: number) => (minor / FACTOR).toFixed(CURRENCY.fractionDigits);
/** Price the customer pays. */
export const effectivePrice = (p: { price: number; discount_price?: number | null }) => p.discount_price ?? p.price;
export const discountPercent = (p: { price: number; discount_price?: number | null }) =>
  p.discount_price ? Math.round((1 - p.discount_price / p.price) * 100) : 0;
