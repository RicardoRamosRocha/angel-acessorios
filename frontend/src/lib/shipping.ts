export const FREE_SHIPPING_THRESHOLD = 150;

export function qualifiesForFreeShipping(subtotal: number) {
  return subtotal >= FREE_SHIPPING_THRESHOLD;
}

export function amountUntilFreeShipping(subtotal: number) {
  return Math.max(0, Math.round((FREE_SHIPPING_THRESHOLD - subtotal) * 100) / 100);
}
