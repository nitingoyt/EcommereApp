import { useContext, useState } from "react";
import axios from "axios";
import PropTypes from "prop-types";
import { toast } from "react-toastify";
import { ShopContext } from "../context/ShopContext";
import { backendUrl } from "../config";

export default function ItemReturn({ orderId, line, quantity, status, returns = [], hasExchange, guestToken, reload }) {
  const { token } = useContext(ShopContext);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const active = returns.filter((item) => item.status !== "Declined");
  const remaining = quantity - active.reduce((sum, item) => sum + item.quantity, 0);
  const available = status === "Delivered" && !hasExchange && remaining > 0 && !active.some((item) => item.status === "Requested");

  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const path = guestToken ? "/api/order/guest/return" : "/api/order/return";
      await axios.post(backendUrl + path, {
        orderId, line, quantity: Number(form.get("quantity")), reason: form.get("reason"),
        ...(guestToken && { accessToken: guestToken }),
      }, { headers: guestToken ? {} : { token } });
      setEditing(false);
      toast.success("Return requested.");
      await reload();
    } catch (error) {
      toast.error(error.response?.data?.message ?? "Could not request a return.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="mt-2 text-sm">
    {returns.map((entry) => <p key={entry.id}>Return {entry.status.toLowerCase()} · {entry.quantity} {entry.quantity === 1 ? "item" : "items"}</p>)}
    {available && (editing ? <form className="mt-2 flex flex-col items-start gap-2" onSubmit={submit}>
      <label>Quantity <input className="w-16 border p-1" name="quantity" type="number" min="1" max={remaining} defaultValue={1} required /></label>
      <label>Reason<textarea className="block w-full border p-2" name="reason" required maxLength={240} /></label>
      <div className="flex gap-3">
        <button className="border px-2 py-1" disabled={busy}>Submit return</button>
        <button type="button" className="underline" disabled={busy} onClick={() => setEditing(false)}>Close</button>
      </div>
    </form> : <button type="button" className="underline" onClick={() => setEditing(true)}>Return this item</button>)}
  </div>;
}

ItemReturn.propTypes = {
  orderId: PropTypes.string.isRequired,
  line: PropTypes.number.isRequired,
  quantity: PropTypes.number.isRequired,
  status: PropTypes.string.isRequired,
  returns: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string, status: PropTypes.string, quantity: PropTypes.number })),
  hasExchange: PropTypes.bool,
  guestToken: PropTypes.string,
  reload: PropTypes.func.isRequired,
};
