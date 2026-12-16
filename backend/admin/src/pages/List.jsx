import Add from "./Add";
import PropTypes from "prop-types";
import axios from "axios";
import { useCallback, useEffect, useState } from "react";
import { backendUrl, currency as fallbackCurrency, getProductImage } from "../config";
import { toast } from "react-toastify";

const List = ({ token }) => {
  const [page, setPage] = useState(1);
  const [restock, setRestock] = useState(false);
  const [hasNext, setHasNext] = useState(false);
  const [currency, setCurrency] = useState(fallbackCurrency);
  const [list, setList] = useState([]);
  const [demoPreview, setDemoPreview] = useState(false);
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchList = useCallback(async (signal) => {
    try {
      const { data } = await axios.get(backendUrl + "/api/product/manage", { signal, params: { page, restock } })
        .catch((error) => {
          if (error.response?.status !== 503) throw error;
          return axios.get(backendUrl + "/api/product/list", { signal });
        });
      if (data.success) {
        setDemoPreview(Boolean(data.demoPreview));
        setList(data.products);
        if (data.currency) setCurrency(data.currency === "inr" ? "₹" : "$");
        setHasNext(Boolean(data.hasNext));
      } else {
        toast.error(data.message);
      }
    } catch (error) {
      if (!axios.isCancel(error)) toast.error(error.response?.data?.message || error.message);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [page, restock]);

  const removeProduct = async (id) => {
    try {
      const { data } = await axios.post(backendUrl + "/api/product/remove", { id }, { headers: { token } });
      if (!data.success) return toast.error(data.message);
      toast.success(data.message);
      await fetchList();
    } catch (error) {
      toast.error(error.response?.data?.message || error.message);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    fetchList(controller.signal);
    return () => controller.abort();
  }, [fetchList]);

  if (editing) return <section>
    <button onClick={() => setEditing(null)} className="mb-4 underline">Back to products</button>
    <h1 className="mb-4 text-xl">Edit product</h1>
    <Add key={editing._id} token={token} product={editing} onSaved={() => {
      setEditing(null);
      fetchList();
    }} />
  </section>;

  return (
    <>
      <h1 className="mb-4 text-xl font-medium">Products</h1>
      {demoPreview && <p className="mb-4 text-sm" role="status">Viewing demo products while the database reconnects.</p>}
      {!demoPreview && <label className="mb-4 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={restock} onChange={(event) => {
          setPage(1);
          setRestock(event.target.checked);
        }} />
        Needs restocking (5 or fewer in any size or color)
      </label>}
      {loading && <p role="status">Loading products…</p>}
      {!loading && !list.length && <p>{restock ? "No products on the restock list." : "No products have been added."}</p>}
      <ul className="flex flex-col gap-2">
        {list.map((item) => (
          <li key={item._id} className="grid grid-cols-[3rem_1fr_auto] items-center gap-3 border bg-white p-3 text-sm md:grid-cols-[3rem_2fr_1fr_1fr_auto]">
            {item.image?.[0] ? <img className="w-12" src={getProductImage(item.image[0])} alt="" loading="lazy" /> : <span />}
            <div>
              <p>{item.name}</p>
              <p className="mt-1 text-xs text-stone-600">
                {(item.variants?.length ? item.variants : item.sizes?.map((size) => ({ size, sku: size })))
                  ?.map(({ size, sku, color }) => [color, size, item.stock?.[sku] ?? 0].filter((value) => value !== undefined).join(" · ")).join(" / ")}
              </p>
            </div>
            <p className="hidden md:block">{item.category}</p>
            <p>{currency}{item.price.toFixed(2)}</p>
            {!demoPreview && <div className="flex gap-3"><button type="button" onClick={() => setEditing(item)} className="underline">Edit</button><button type="button" onClick={() => removeProduct(item._id)} className="text-red-700 hover:underline">
              Remove
            </button></div>}
          </li>
        ))}
      </ul>
      {!demoPreview && <nav className="mt-4 flex gap-4" aria-label="Product pages">
        <button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
        <span>Page {page}</span>
        <button disabled={!hasNext} onClick={() => setPage(page + 1)}>Next</button>
      </nav>}
    </>
  );
};

List.propTypes = { token: PropTypes.string.isRequired };
export default List;
