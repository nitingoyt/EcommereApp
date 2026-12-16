// Allocate the rounding remainder across rows so their discounts sum to the order discount.
export function allocateDiscount(items, cents, eligible = () => true) {
  const subtotals = items.map((item) => eligible(item) ? Math.round(item.price * 100) * item.quantity : 0);
  const subtotal = subtotals.reduce((sum, value) => sum + value, 0);
  if (!cents || !subtotal) return subtotals.map(() => 0);
  let running = 0;
  let allocated = 0;
  return subtotals.map((value) => {
    running += value;
    const next = proportionalCents(cents, running, subtotal);
    const share = next - allocated;
    allocated = next;
    return share;
  });
}

export function proportionalCents(total, part, whole) {
  return Number((BigInt(total) * BigInt(part) + BigInt(whole) / 2n) / BigInt(whole));
}
