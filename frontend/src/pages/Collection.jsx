import { useContext, useEffect, useState } from "react";
import { ShopContext } from "../context/ShopContext";
import axios from "axios";
import { useSearchParams } from "react-router-dom";
import { backendUrl } from "../config";
import { assets } from "../assets/assets";
import Title from "../components/Title";
import ProductItem from "../components/ProductItem";

const Collection = () => {
  const { catalogStatus, search, showSearch } = useContext(ShopContext);
  const [showFilter, setShowFilter] = useState(false);
  const [params, setParams] = useSearchParams();
  const category = params.getAll("category");
  const subCategory = params.getAll("type");
  const sizes = params.getAll("size");
  const colors = params.getAll("color");
  const fit = params.getAll("fit");
  const fabric = params.get("fabric") ?? "";
  const minPrice = params.get("minPrice") ?? "";
  const maxPrice = params.get("maxPrice") ?? "";
  const hasFilters = [...category, ...subCategory, ...sizes, ...colors, ...fit, fabric, minPrice, maxPrice].some(Boolean) ||
    params.get("inStock") === "true";
  const [catalogColors, setCatalogColors] = useState([]);
  const inStock = params.get("inStock") === "true";
  const sortType = params.get("sort") ?? "relevant";

  function toggleFilter(key, value, enabled) {
    const next = new URLSearchParams(params);
    const current = next.getAll(key).filter((item) => item !== value);
    next.delete(key);
    for (const item of enabled ? [...current, value] : current) next.append(key, item);
    setParams(next);
  }

  function setFilter(key, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next);
  }

  const [cursor, setCursor] = useState({ key: "", page: 1 });
  const [results, setResults] = useState({ key: "", products: [] });
  const query = new URLSearchParams({
    search: showSearch ? search : "",
    category: category.join(","),
    subCategory: subCategory.join(","),
    sort: sortType,
    size: sizes.join(","),
    inStock: String(inStock),
    color: colors.join(","), fit: fit.join(","), fabric, minPrice, maxPrice,
  }).toString();
  const page = cursor.key === query ? cursor.page : 1;
  const key = query + "&page=" + page;
  const filterProducts = results.key === key ? results.products : [];

  useEffect(() => {
    if (!["ready", "demo"].includes(catalogStatus)) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      axios.get(backendUrl + "/api/product/list?" + key, { signal: controller.signal })
        .then(({ data }) => setResults({ key, products: data.products, hasNext: data.hasNext }))
        .catch((error) => {
          if (!axios.isCancel(error)) setResults({ key, products: [], error: true });
        });
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key, catalogStatus]);

  useEffect(() => {
    if (catalogStatus !== "ready") return;
    const controller = new AbortController();
    axios.get(backendUrl + "/api/product/colors", { signal: controller.signal })
      .then(({ data }) => setCatalogColors(data.colors)).catch(() => {});
    return () => controller.abort();
  }, [catalogStatus]);

  return (
    <div className="flex flex-col sm:flex-row gap-1 sm:gap-10 pt-10 border-t">
      {/* Filter Options */}
      <div className="min-w-60">
        <button type="button" onClick={() => setShowFilter(!showFilter)} aria-expanded={showFilter}
          className="my-2 flex items-center gap-3 text-xl sm:hidden">
          Filters <img className={`h-3 ${showFilter ? "rotate-90" : ""}`} src={assets.dropdown_icon} alt="" />
        </button>
        <div className={`space-y-4 ${showFilter ? "" : "hidden sm:block"}`}>
          {[
            ["category", "Department", ["Women", "Men", "Kids"], category],
            ["type", "Clothing type", ["Topwear", "Bottomwear", "Winterwear"], subCategory],
            ["size", "Size", ["XS", "S", "M", "L", "XL", "XXL"], sizes],
            ["fit", "Fit", ["Slim", "Regular", "Relaxed", "Oversized"], fit],
            ["color", "Color", [...new Set([...catalogColors, ...colors])], colors],
          ].filter(([, , options]) => options.length).map(([key, label, options, selected]) => (
            <fieldset key={key} className="space-y-2 border px-4 pb-3 text-sm">
              <legend className="px-1 font-medium">{label}</legend>
              {options.map((value) => (
                <label key={value} className="flex items-center gap-2">
                  <input type="checkbox" checked={selected.includes(value)}
                    onChange={(event) => toggleFilter(key, value, event.target.checked)} />
                  {value}
                </label>
              ))}
            </fieldset>
          ))}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={inStock}
              onChange={(event) => setFilter("inStock", event.target.checked ? "true" : "")} />
            In stock only
          </label>
          <label className="block text-sm">Fabric
            <input className="mt-1 block w-full border px-2 py-1" value={fabric} maxLength={80}
              placeholder="e.g. cotton" onChange={(event) => setFilter("fabric", event.target.value)} />
          </label>
          <fieldset className="grid grid-cols-2 gap-2 text-sm">
            <legend>Price range</legend>
            {[["Min", "minPrice", minPrice], ["Max", "maxPrice", maxPrice]].map(([label, key, value]) => (
              <label key={key}>{label}
                <input type="number" min="0" step="0.01" className="block w-24 border px-2 py-1" value={value}
                  onChange={(event) => setFilter(key, event.target.value)} />
              </label>
            ))}
          </fieldset>
          {hasFilters && (
            <button type="button" className="text-sm underline" onClick={() => setParams(sortType === "relevant" ? {} : { sort: sortType })}>
              Clear filters
            </button>
          )}
        </div>
      </div>
      {/* Right Side */}
      <div className="flex-1">
        <div className="flex justify-between text-base sm:text-2xl mb-4">
          <Title text1={"ALL"} text2={"COLLECTIONS"} />
          {/* Product Sort */}
          <select
            aria-label="Sort clothing"
            value={sortType}
            onChange={(event) => setFilter("sort", event.target.value)}
            className="border-2 border-gray-300 text-sm px-2"
          >
            <option value="relevant">Sort by: Relevant</option>
            <option value="low-high">Sort by: Low to High</option>
            <option value="high-low">Sort by: High to Low</option>
          </select>
        </div>

        {/* Map Products */}
        {(catalogStatus === "loading" || (["ready", "demo"].includes(catalogStatus) && results.key !== key)) && <p role="status" className="py-5">Loading the collection…</p>}
        {results.key === key && !filterProducts.length && (
          <p className="py-5">{results.error ? "Could not load products." : "No products match your search or filters."}</p>
        )}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 gap-y-6">
          {filterProducts.map((item) => (
            <ProductItem
              key={item._id}
              name={item.name}
              id={item._id}
              price={item.price}
              image={item.image}
              variants={item.variants}
            />
          ))}
          
        </div>
        {results.key === key && (page > 1 || results.hasNext) && <nav className="mt-6 flex items-center gap-4" aria-label="Catalog pages">
          <button disabled={page <= 1} onClick={() => setCursor({ key: query, page: page - 1 })}>Previous</button>
          <span>Page {page}</span>
          <button disabled={!results.hasNext} onClick={() => setCursor({ key: query, page: page + 1 })}>Next</button>
        </nav>}
      </div>
    </div>
  );
};

export default Collection;
