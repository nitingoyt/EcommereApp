import { useContext, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { backendUrl } from "../config";
import { ShopContext } from "../context/ShopContext";
import ProductItem from "../components/ProductItem";

export default function Wishlist() {
  const { savedIds, toggleSaved, catalogStatus } = useContext(ShopContext);
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const key = savedIds.join(",");

  useEffect(() => {
    if (!savedIds.length) return;
    const controller = new AbortController();
    const batches = [];
    for (let i = 0; i < savedIds.length; i += 100) {
      batches.push(axios.post(backendUrl + "/api/product/lookup", { ids: savedIds.slice(i, i + 100) },
        { signal: controller.signal, timeout: 10000 }));
    }
    Promise.all(batches).then((responses) => {
      setResult({ key, attempt, products: responses.flatMap(({ data }) => data.products) });
    }).catch((error) => {
      if (!axios.isCancel(error)) setResult({ key, attempt, error: true });
    });
    return () => controller.abort();
  }, [savedIds, key, attempt, catalogStatus]);

  const current = result?.key === key && result.attempt === attempt ? result : null;
  const byId = new Map(current?.products?.map((product) => [product._id, product]));
  const missing = current?.products ? savedIds.filter((id) => !byId.has(id)) : [];
  const visible = savedIds.map((id) => byId.get(id)).filter(Boolean);

  return (
    <section className="border-t py-10">
      <h1 className="prata-regular text-3xl">Your wishlist</h1>
      <p className="mt-2 text-sm text-stone-600">Your saved styles stay in this browser.</p>
      {!savedIds.length ? (
        <p className="mt-6">Save a style to find it here later. <Link to="/collection" className="underline">Browse clothing</Link></p>
      ) : !current ? <p className="mt-6" role="status">Loading your styles…</p> : current.error ? (
        <p className="mt-6" role="status">Could not load your saved styles. <button type="button" className="underline"
          onClick={() => setAttempt(attempt + 1)}>Try again</button></p>
      ) : (
        <>
          {missing.length > 0 && <ul className="mt-4 space-y-2 text-sm">
            {missing.map((id) => <li key={id}>
              {catalogStatus === "demo" ? "This saved style is unavailable in the preview." : "This saved style is unavailable."}{" "}
              <button type="button" className="underline" onClick={() => toggleSaved(id)}>Remove</button>
            </li>)}
          </ul>}
          <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            {visible.map((product) => <ProductItem key={product._id} id={product._id}
              image={product.image} variants={product.variants} name={product.name} price={product.price} />)}
          </div>
        </>
      )}
    </section>
  );
}
