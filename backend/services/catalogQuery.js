export const catalogOptions = {
  $cond: [
    { $gt: [{ $size: { $ifNull: ["$variants", []] } }, 0] },
    { $map: { input: "$variants", in: { key: "$$this.sku", size: "$$this.size" } } },
    { $map: { input: { $ifNull: ["$sizes", []] }, in: { key: "$$this", size: "$$this" } } },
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
  const inStock = query.inStock === "true";
  const search = typeof query.search === "string" ? query.search.trim().slice(0, 100) : "";
  const priceOrder = query.sort === "low-high" ? 1 : query.sort === "high-low" ? -1 : 0;
  const featured = query.featured === "true";
  const filter = {};
  if (category.length) filter.category = { $in: category };
  if (subCategory.length) filter.subCategory = { $in: subCategory };
  if (sizes.length || inStock) {
    const conditions = [];
    if (sizes.length) conditions.push({ $in: ["$$this.size", sizes] });
    if (inStock) conditions.push({ $in: ["$$this.key", stockKeysAbove(0)] });
    filter.$expr = { $anyElementTrue: [{ $map: { input: catalogOptions, in: { $and: conditions } } }] };
  }
  if (featured) filter.bestseller = true;
  if (search) filter.name = new RegExp(search.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&"), "i");
  const sort = priceOrder ? { price: priceOrder, _id: 1 } : { date: -1, _id: 1 };
  const skip = (page - 1) * limit;
  return { filter, sort, skip, limit, category, subCategory, priceOrder, search, featured, sizes, inStock };
}

export function listDemo(products, query) {
  if (query.page === undefined) return { products };
  const { category, subCategory, priceOrder, search, skip, limit, featured, sizes, inStock } = readCatalogQuery(query);
  const normalized = search.toLowerCase();
  const matches = products.filter((product) => (
    (!category.length || category.includes(product.category)) &&
    (!subCategory.length || subCategory.includes(product.subCategory)) &&
    (!(sizes.length || inStock) || (product.variants?.length ? product.variants : product.sizes.map((size) => ({ size, sku: size }))).some(({ size, sku }) =>
      (!sizes.length || sizes.includes(size)) && (!inStock || product.stock?.[sku] > 0))) &&
    (!featured || product.bestseller) &&
    product.name.toLowerCase().includes(normalized)
  ));
  if (priceOrder) matches.sort((a, b) => priceOrder * (a.price - b.price) || a._id.localeCompare(b._id));
  return { products: matches.slice(skip, skip + limit), hasNext: matches.length > skip + limit };
}
