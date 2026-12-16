export const catalogOptions = {
  $cond: [
    { $gt: [{ $size: { $ifNull: ["$variants", []] } }, 0] },
    { $map: { input: "$variants", in: { key: "$$this.sku", size: "$$this.size", color: { $toLower: "$$this.color" } } } },
    { $map: { input: { $ifNull: ["$sizes", []] }, in: { key: "$$this", size: "$$this", color: "" } } },
  ],
};

export const stockKeysAbove = (minimum) => ({
  $map: {
    input: {
      $filter: {
        input: { $objectToArray: { $ifNull: ["$stock", {}] } },
        cond: { $gt: ["$$this.v", minimum] },
      },
    },
    in: "$$this.k",
  },
});

export function readCatalogQuery(query) {
  const number = Number.parseInt(query.page, 10);
  const page = Number.isSafeInteger(number) && number > 0 ? number : 1;
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 24));
  const values = (value) => typeof value === "string" ? value.split(",").filter(Boolean).slice(0, 10) : [];
  const category = values(query.category);
  const subCategory = values(query.subCategory);
  const sizes = values(query.size).filter((size) =>
    /^[A-Za-z0-9_-]{1,20}$/.test(size) && !["__proto__", "constructor", "prototype"].includes(size));
  const colors = values(query.color).map((value) => value.trim().toLowerCase().slice(0, 50)).filter(Boolean);
  const fit = values(query.fit).filter((value) => ["Slim", "Regular", "Relaxed", "Oversized"].includes(value));
  const fabric = typeof query.fabric === "string" ? query.fabric.trim().slice(0, 80) : "";
  const price = (value) => typeof value === "string" && /^\d+(\.\d{1,2})?$/.test(value) && Number.isSafeInteger(Math.round(Number(value) * 100))
    ? Number(value) : null;
  const minimum = price(query.minPrice);
  const maximum = price(query.maxPrice);
  const inStock = query.inStock === "true";
  const search = typeof query.search === "string" ? query.search.trim().slice(0, 100) : "";
  const priceOrder = query.sort === "low-high" ? 1 : query.sort === "high-low" ? -1 : 0;
  const featured = query.featured === "true";
  const filter = {};
  if (category.length) filter.category = { $in: category };
  if (subCategory.length) filter.subCategory = { $in: subCategory };
  if (fit.length) filter.fit = { $in: fit };
  if (fabric) filter.material = new RegExp(fabric.replace(/[.*+?^$()|[\]{}\\]/g, "\\$&"), "i");
  if (minimum !== null || maximum !== null) filter.price = {
    ...(minimum !== null && { $gte: minimum }), ...(maximum !== null && { $lte: maximum }),
  };
  if (sizes.length || colors.length || inStock) {
    const conditions = [];
    if (sizes.length) conditions.push({ $in: ["$$this.size", sizes] });
    if (colors.length) conditions.push({ $in: ["$$this.color", colors] });
    if (inStock) conditions.push({ $in: ["$$this.key", stockKeysAbove(0)] });
    filter.$expr = { $anyElementTrue: [{ $map: { input: catalogOptions, in: { $and: conditions } } }] };
  }
  if (featured) filter.bestseller = true;
  if (search) filter.name = new RegExp(search.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&"), "i");
  const sort = priceOrder ? { price: priceOrder, _id: 1 } : { date: -1, _id: 1 };
  const skip = (page - 1) * limit;
  return { filter, sort, skip, limit, category, subCategory, priceOrder, search, featured, sizes, inStock, colors, fit, fabric, minimum, maximum };
}

export function listDemo(products, query) {
  if (query.page === undefined) return { products };
  const { category, subCategory, priceOrder, search, skip, limit, featured, sizes, inStock, colors, fit, fabric, minimum, maximum } = readCatalogQuery(query);
  const normalized = search.toLowerCase();
  const matches = products.filter((product) => (
    (!category.length || category.includes(product.category)) &&
    (!subCategory.length || subCategory.includes(product.subCategory)) &&
    (!fit.length || fit.includes(product.fit)) &&
    (!fabric || product.material?.toLowerCase().includes(fabric.toLowerCase())) &&
    (minimum === null || product.price >= minimum) && (maximum === null || product.price <= maximum) &&
    (!(sizes.length || colors.length || inStock) || (product.variants?.length ? product.variants : product.sizes.map((size) => ({ size, sku: size }))).some(({ size, sku, color }) =>
      (!sizes.length || sizes.includes(size)) && (!colors.length || colors.includes(color?.toLowerCase())) && (!inStock || product.stock?.[sku] > 0))) &&
    (!featured || product.bestseller) &&
    product.name.toLowerCase().includes(normalized)
  ));
  if (priceOrder) matches.sort((a, b) => priceOrder * (a.price - b.price) || a._id.localeCompare(b._id));
  return { products: matches.slice(skip, skip + limit), hasNext: matches.length > skip + limit };
}
