export function getOption(product, key) {
  const variant = product?.variants?.find((row) => row.sku === key);
  if (variant) return { size: variant.size, sku: variant.sku, color: variant.color, imageIndex: variant.imageIndex };
  if (product?.variants?.length || !product?.sizes?.includes(key)) return null;
  return { size: key, sku: product._id.toString() + "-" + key };
}

export function parseVariants(value, sizes) {
  const rows = JSON.parse(value);
  if (!Array.isArray(rows) || rows.length > 80) throw new Error("Provide up to 80 color variants.");
  const seen = new Set(sizes.map((size) => size.toUpperCase()));
  const pairs = new Set();
  return rows.map((row) => {
    const sku = typeof row?.sku === "string" ? row.sku.trim().toUpperCase() : "";
    const color = typeof row?.color === "string" ? row.color.trim() : "";
    const { size, stock, imageIndex } = row ?? {};
    const pair = color.toLowerCase() + "|" + size;
    if (!/^[A-Z0-9][A-Z0-9_-]{1,39}$/.test(sku) || seen.has(sku) || pairs.has(pair)
        || !color || color.length > 50 || !sizes.includes(size)
        || !Number.isSafeInteger(stock) || stock < 0 || !Number.isInteger(imageIndex) || imageIndex < 0 || imageIndex > 3) {
      throw new Error("Each color and size needs a unique SKU, a valid photo number, and a stock quantity.");
    }
    seen.add(sku);
    pairs.add(pair);
    return { sku, color, size, stock, imageIndex };
  });
}
