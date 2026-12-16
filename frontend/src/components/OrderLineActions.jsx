import { useContext, useState } from "react";
import PropTypes from "prop-types";
import axios from "axios";
import { toast } from "react-toastify";
import { ShopContext } from "../context/ShopContext";

export default function OrderLineActions({ item, reload }) {
  const { backendUrl, token } = useContext(ShopContext);
  const [mode, setMode] = useState("");
  const [options, setOptions] = useState([]);
  const [busy, setBusy] = useState(false);
  const { orderId, line, exchange } = item;

  async function showReplacements() {
    setBusy(true);
    try {
      const { data } = await axios.post(backendUrl + "/api/product/single", { productId: item._id });
      const product = data.product;
      if (!product) throw new Error("This style is no longer available.");
      const variants = product.variants?.length ? product.variants : product.sizes.map((size) => ({ size, sku: size }));
      setOptions(variants.filter(({ sku }) => sku !== (item.option ?? item.size) && product.stock?.[sku] > 0)
        .map((row) => ({ ...row, stock: product.stock[row.sku] })));
      setMode("exchange");
    } catch (error) {
      toast.error(error.response?.data?.message || error.message);
    } finally {
      setBusy(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const isExchange = mode === "exchange";
    const path = isExchange ? "/api/order/exchange" : "/api/product/fit-review";
    const fields = isExchange ? { option: form.get("option"), quantity: Number(form.get("quantity")) }
      : { fit: form.get("fit"), comment: form.get("comment") };
    setBusy(true);
    try {
      await axios.post(backendUrl + path, { orderId, line, ...fields }, { headers: { token } });
      toast.success(isExchange ? "Exchange requested." : "Fit review saved.");
      setMode("");
      if (isExchange) await reload();
    } catch (error) {
      toast.error(error.response?.data?.message || error.message);
    } finally {
      setBusy(false);
    }
  }

  return <div className="mt-3 text-sm">
    {exchange && <p>Exchange {exchange.status.toLowerCase()} · {[exchange.color, exchange.size].filter(Boolean).join(" / ")} × {exchange.quantity}</p>}
    {item.status === "Delivered" && <div className="flex flex-wrap gap-3">
      {(!exchange || exchange.status === "Declined") && !item.returns?.some((entry) => entry.status !== "Declined") && <button type="button" disabled={busy} className="underline" onClick={showReplacements}>Request exchange</button>}
      <button type="button" className="underline" disabled={busy} onClick={() => setMode("review")}>Write a fit review</button>
    </div>}
    {mode && <form onSubmit={submit} className="mt-3 flex flex-col items-start gap-2">
      {mode === "review" ? <>
        <label>How did it fit?
          <select name="fit" defaultValue="" required className="ml-2 border p-1">
            <option value="" disabled>Select fit</option>
            {["Runs small", "True to size", "Runs large"].map((fit) => <option key={fit}>{fit}</option>)}
          </select>
        </label>
        <textarea name="comment" aria-label="Fit notes" placeholder="Optional fit notes" maxLength={400} className="border p-2" />
      </> : options.length ? <>
        <label>Replacement
          <select name="option" required className="ml-2 border p-1">
            {options.map(({ sku, size, color, stock }) => <option key={sku} value={sku}>{[color, size].filter(Boolean).join(" / ")} · {stock} available</option>)}
          </select>
        </label>
        <label>Quantity <input name="quantity" type="number" required min={1} max={item.quantity} defaultValue={1} className="w-16 border p-1" /></label>
      </> : <p>No replacement sizes or colors are available.</p>}
      <div className="flex gap-3">
        {(mode === "review" || options.length > 0) && <button className="border px-3 py-1" disabled={busy}>Submit</button>}
        <button type="button" className="underline" disabled={busy} onClick={() => setMode("")}>Close</button>
      </div>
    </form>}
  </div>;
}

OrderLineActions.propTypes = {
  item: PropTypes.shape({
    _id: PropTypes.string.isRequired,
    orderId: PropTypes.string.isRequired,
    line: PropTypes.number.isRequired,
    status: PropTypes.string.isRequired,
    size: PropTypes.string,
    option: PropTypes.string,
    quantity: PropTypes.number.isRequired,
    returns: PropTypes.arrayOf(PropTypes.shape({ status: PropTypes.string })),
    exchange: PropTypes.shape({
      status: PropTypes.string.isRequired,
      color: PropTypes.string,
      size: PropTypes.string.isRequired,
      quantity: PropTypes.number.isRequired,
    }),
  }).isRequired,
  reload: PropTypes.func.isRequired,
};
