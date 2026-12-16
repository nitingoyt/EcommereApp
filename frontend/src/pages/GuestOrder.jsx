import { useCallback, useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import { backendUrl, getProductImage } from "../config";
import { deliveryDateLabel } from "../delivery";
import ItemReturn from "../components/ItemReturn";

export default function GuestOrder() {
  const { hash, search } = useLocation();
  const [orderId, accessToken] = hash.slice(1).split(".");
  const returning = new URLSearchParams(search).get("payment") === "return";
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const valid = /^[a-f0-9]{24}$/.test(orderId) && /^[a-f0-9]{64}$/.test(accessToken ?? "");

  const reload = useCallback(async (signal) => {
    if (!valid) return;
    try {
      const { data } = await axios.post(backendUrl + "/api/order/guest/status", { orderId, accessToken }, { signal });
      setOrder(data.order);
      setError("");
    } catch (failure) {
      if (!axios.isCancel(failure)) setError(failure.response?.data?.message ?? "Could not load your order.");
    }
  }, [valid, orderId, accessToken]);

  useEffect(() => {
    const controller = new AbortController();
    void reload(controller.signal);
    const timer = returning ? setTimeout(() => reload(controller.signal), 2500) : null;
    return () => { clearTimeout(timer); controller.abort(); };
  }, [reload, returning]);

  async function continuePayment() {
    setBusy(true);
    try {
      const { data } = await axios.post(backendUrl + "/api/order/guest/payment-link", { orderId, accessToken });
      window.location.assign(data.paymentUrl);
    } catch (failure) {
      toast.error(failure.response?.data?.message ?? "Could not open payment.");
      await reload();
    } finally {
      setBusy(false);
    }
  }

  if (!valid) return <p className="py-10">Open the order link you received at checkout.</p>;
  if (!order || order._id !== orderId) return <p className="py-10" role="status">{error || "Loading your order…"}</p>;
  return (
    <section className="mx-auto max-w-2xl space-y-4 border-t py-10">
      <h1 className="text-2xl font-medium">Your NEVER order</h1>
      <p className="text-sm text-stone-600">Keep this private link to check your order later.</p>
      <button className="border px-3 py-1 text-sm" onClick={async () => {
        try {
          await navigator.clipboard.writeText(new URL("/guest-order" + hash, window.location.origin).href);
          toast.success("Order link copied.");
        } catch { toast.info("Copy the link from your address bar."); }
      }}>Copy order link</button>
      {order.delivery?.estimatedFrom && ["Order Placed", "Packing", "Shipped", "Out for delivery"].includes(order.status) &&
        <p className="text-sm">Estimated delivery {deliveryDateLabel(order.delivery)}</p>}
      <p role="status">{error || order.status} · {order.currency === "inr" ? "₹" : "$"}{order.amount.toFixed(2)}</p>
      {order.trackingLink ? <a href={order.trackingLink} target="_blank" rel="noopener noreferrer" className="underline">
        Track shipment {order.trackingNumber}
      </a> : order.trackingNumber && <p>Tracking {order.trackingNumber}</p>}
      {order.status === "Awaiting payment" && <button onClick={continuePayment} disabled={busy} className="border px-3 py-2">Continue payment</button>}
      <ul className="divide-y">
        {order.items.map((item, line) => <li key={line} className="flex items-start gap-3 py-4">
          {item.image?.[0] && <img src={getProductImage(item.image[0])} alt="" className="w-16" />}
          <div>
            <p>{item.name}</p><p className="text-sm">{[item.color, item.size].filter(Boolean).join(" / ")} × {item.quantity}</p>
            <ItemReturn orderId={orderId} line={line} quantity={item.quantity} status={order.status} guestToken={accessToken}
              returns={order.returns?.filter((entry) => entry.line === line)} reload={() => reload()} />
          </div>
        </li>)}
      </ul>
      <button className="mr-4 underline" onClick={() => reload()}>Refresh status</button>
      <Link className="underline" to="/collection">Continue shopping</Link>
    </section>
  );
}
