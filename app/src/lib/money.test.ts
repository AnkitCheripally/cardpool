import { describe, expect, it } from 'vitest';
import {
  computeBreakdown,
  estimateDiscountPaise,
  formatInr,
  paiseToRupeeInput,
  parseRupeesToPaise,
} from './money';
import { validateAmount } from './validation';

describe('formatInr', () => {
  it('formats whole rupees without decimals, Indian grouping', () => {
    expect(formatInr(100_000)).toBe('₹1,000');
    expect(formatInr(10_000_000)).toBe('₹1,00,000');
    expect(formatInr(500)).toBe('₹5');
  });
  it('formats paise fraction and negatives', () => {
    expect(formatInr(100_050)).toBe('₹1,000.50');
    expect(formatInr(-500)).toBe('−₹5');
  });
});

describe('parseRupeesToPaise', () => {
  it('parses plain, grouped and decimal input', () => {
    expect(parseRupeesToPaise('1000')).toBe(100_000);
    expect(parseRupeesToPaise('1,000.50')).toBe(100_050);
    expect(parseRupeesToPaise('₹250')).toBe(25_000);
  });
  it('rejects invalid input', () => {
    expect(parseRupeesToPaise('')).toBeNull();
    expect(parseRupeesToPaise('abc')).toBeNull();
    expect(parseRupeesToPaise('1.234')).toBeNull();
    expect(parseRupeesToPaise('-5')).toBeNull();
  });
  it('round-trips via paiseToRupeeInput', () => {
    expect(paiseToRupeeInput(100_000)).toBe('1000');
    expect(paiseToRupeeInput(100_050)).toBe('1000.50');
  });
});

describe('discount + breakdown math', () => {
  it('estimates discount capped at max', () => {
    expect(estimateDiscountPaise(250_000, 1000, 50_000)).toBe(25_000); // 10% of ₹2,500
    expect(estimateDiscountPaise(2_500_000, 1000, 50_000)).toBe(50_000); // capped
    expect(estimateDiscountPaise(0, 1000, 50_000)).toBe(0);
  });
  it('net payable = amount + ₹5 fee; saving = discount − fee', () => {
    const b = computeBreakdown(100_000, 10_000, 500);
    expect(b.netPayablePaise).toBe(100_500);
    expect(b.netSavingPaise).toBe(9_500);
  });
});

describe('validateAmount', () => {
  const limits = { minAmountPaise: 10_000, maxAmountPaise: 5_000_000, dailyLimitPaise: 2_000_000 };
  it('accepts in-range amounts', () => expect(validateAmount(100_000, limits)).toBeNull());
  it('flags empty, below-min, above-max and above-daily', () => {
    expect(validateAmount(null, limits)).toMatch(/Enter an amount/);
    expect(validateAmount(5_000, limits)).toMatch(/Minimum/);
    expect(validateAmount(6_000_000, limits)).toMatch(/Maximum per order/);
    expect(validateAmount(3_000_000, limits)).toMatch(/daily limit/);
  });
});
