import { formatInr } from './money';
export interface AmountLimits {
  minAmountPaise: number;
  maxAmountPaise: number;
  dailyLimitPaise: number;
}
/** Inline validation message for the amount field, or null when valid. */
export function validateAmount(amountPaise: number | null, limits: AmountLimits | null): string | null {
  if (amountPaise === null) return 'Enter an amount in rupees (numbers only, up to 2 decimals).';
  if (amountPaise <= 0) return 'Amount must be more than ₹0.';
  if (!limits) return null;
  if (amountPaise < limits.minAmountPaise)
    return `Minimum for this card is ${formatInr(limits.minAmountPaise)}.`;
  if (amountPaise > limits.maxAmountPaise)
    return `Maximum per order for this card is ${formatInr(limits.maxAmountPaise)}.`;
  if (amountPaise > limits.dailyLimitPaise)
    return `Exceeds this card's daily limit of ${formatInr(limits.dailyLimitPaise)}.`;
  return null;
}
