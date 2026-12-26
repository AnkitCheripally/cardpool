/** Money helpers. All amounts are integer paise; rupees only at the UI edge. */
export function formatInr(paise: number): string {
  const sign = paise < 0 ? '−' : '';
  const abs = Math.abs(paise);
  return (
    sign +
    '₹' +
    (abs / 100).toLocaleString('en-IN', {
      minimumFractionDigits: abs % 100 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    })
  );
}
/** Parse a user-typed rupee string ("1,000.50") to paise; null when invalid/empty. */
export function parseRupeesToPaise(input: string): number | null {
  const cleaned = input.replace(/[₹,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const paise = Math.round(Number(cleaned) * 100);
  return Number.isSafeInteger(paise) ? paise : null;
}
export function paiseToRupeeInput(paise: number): string {
  return paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);
}
/** Estimated discount for an offer at an amount, capped like the backend pre-check. */
export function estimateDiscountPaise(
  amountPaise: number,
  discountBasisPoints: number,
  maxDiscountPaise: number,
): number {
  if (amountPaise <= 0) return 0;
  return Math.min(Math.floor((amountPaise * discountBasisPoints) / 10_000), maxDiscountPaise);
}
export interface Breakdown {
  amountPaise: number;
  discountPaise: number;
  feePaise: number;
  netPayablePaise: number;
  netSavingPaise: number;
}
export function computeBreakdown(amountPaise: number, discountPaise: number, feePaise: number): Breakdown {
  return {
    amountPaise,
    discountPaise,
    feePaise,
    netPayablePaise: amountPaise + feePaise,
    netSavingPaise: discountPaise - feePaise,
  };
}
