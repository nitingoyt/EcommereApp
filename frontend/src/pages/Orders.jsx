import { useCallback, useContext, useEffect, useState } from "react";
import { ShopContext } from "../context/ShopContext";
import Title from "../components/Title";
import { deliveryDateLabel } from "../delivery";
import ItemReturn from "../components/ItemReturn";
import OrderLineActions from "../components/OrderLineActions";
import axios from "axios";
import { Link, useSearchParams } from "react-router-dom";
import { getProductImage } from "../config";
import { toast } from "react-toastify";

const Orders = () => {
  const { backendUrl, token, setToken } = useContext(ShopContext);

  const [params] = useSearchParams();
  const paymentReturn = params.get("payment") === "return";
  const [orderData, setOrderData] = useState([]);
  const [paying, setPaying] = useState("");

  const loadOrderData = useCallback(async (signal) => {
    if (!token) {
      setOrderData([]);
      return;
    }
    try {
      const { data } = await axios.post(backendUrl + "/api/order/userorders", {}, {
        headers: { token }, signal,
      });
      if (data.success) {
        setOrderData(data.orders.flatMap((order) => order.items.map((item, index) => ({
          ...item, line: index, firstOfOrder: index === 0,
          exchange: order.exchanges?.filter((entry) => entry.line === index).at(-1),
          returns: order.returns?.filter((entry) => entry.line === index),
          trackingLink: order.trackingLink, delivery: order.delivery,
          orderId: order._id, status: order.status, paymentMethod: order.paymentMethod, currency: order.currency, trackingNumber: order.trackingNumber, date: order.date,
        }))));
      } else {
        toast.error(data.message);
      }
    } catch (error) {
      if (axios.isCancel(error)) return;
      if (error.response?.status === 401) setToken("");
      toast.error(error.response?.data?.message || error.message);
    }
  }, [backendUrl, setToken, token]);

  useEffect(() => {
    const controller = new AbortController();
    loadOrderData(controller.signal);
    const timer = paymentReturn ? setTimeout(() => loadOrderData(controller.signal), 2500) : null;
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [loadOrderData, paymentReturn]);

  const requestStatus = async (orderId, status) => {
    try {
      const { data } = await axios.post(backendUrl + "/api/order/customer-status", { orderId, status }, { headers: { token } });
      if (!data.success) return toast.error(data.message);
      toast.success(data.status);
      await loadOrderData();
    } catch (error) {
      toast.error(error.response?.data?.message || error.message);
    }
  };

  const resumePayment = async (orderId) => {
    setPaying(orderId);
    try {
      const { data } = await axios.post(backendUrl + "/api/order/payment-link", { orderId }, { headers: { token } });
      window.location.assign(data.paymentUrl);
    } catch (error) {
      toast.error(error.response?.data?.message || error.message);
      await loadOrderData();
    } finally {
      setPaying("");
    }
  };

  if (!token) {
    let recentOrder;
    try { recentOrder = sessionStorage.getItem("neverRecentGuestOrder"); } catch { /* Private browsing can restrict storage. */ }
    return <div className="border-t py-10">
      <p><Link className="underline" to="/login" state={{ next: "/orders" }}>Sign in</Link> to see your account orders.</p>
      {recentOrder?.startsWith("/guest-order#") && <Link className="underline" to={recentOrder}>Open your recent guest order</Link>}
    </div>;
  }

  return (
    <div className="border-t pt-16">
      <div className="text-2xl">
        <Title text1={"MY"} text2={"ORDERS"} />
      </div>

      <div>
        {!orderData.length && <p className="py-4">No orders to show.</p>}
        {orderData.map((item, index) => (
          <div
            key={`${item.orderId}-${index}`}
            className="py-4 border-t border-b text-gray-700 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
          >
            <div className="flex items-start gap-6 text-sm">
              <img className="w-16 sm:w-20" src={getProductImage(item.image?.[0])} alt="" />
              <div>
                <p className="sm:text-base font-medium">{item.name}</p>
                <div className="flex items-center gap-3 mt-1 text-base text-gray-700">
                  <p className="text-lg">
                    {item.currency === "inr" ? "₹" : "$"}
                    {item.price}
                  </p>
                  <p className="">{item.quantity}</p>
                  <p className="">{[item.color, item.size].filter(Boolean).join(" / ")}</p>
                </div>
                <p className="mt-1">
                  Date: <span className="text-gray-400">{new Date(item.date).toDateString()}</span>
                </p>
                <p className="mt-1">
                  Payment: <span className="text-gray-400">{item.paymentMethod === "STRIPE" ? "Online" : item.paymentMethod}</span>
                </p>
                {item.firstOfOrder && item.delivery?.estimatedFrom && ["Order Placed", "Packing", "Shipped", "Out for delivery"].includes(item.status) &&
                  <p className="mt-1">Estimated delivery {deliveryDateLabel(item.delivery)}</p>}
                <OrderLineActions item={item} reload={() => loadOrderData()} />
                <ItemReturn orderId={item.orderId} line={item.line} quantity={item.quantity} status={item.status} returns={item.returns}
                  hasExchange={!!item.exchange && item.exchange.status !== "Declined"} reload={() => loadOrderData()} />
              </div>
            </div>
            <div className="md:w-1/2 flex flex-wrap gap-2 justify-between">
              <div className="flex items-center gap-2">
                <p className="min-w-2 h-2 rounded-full bg-green-500"></p>
                <p className="text-sm md:text-base">{paymentReturn && item.status === "Awaiting payment" ? "Awaiting payment confirmation" : item.status}{!item.trackingLink && item.trackingNumber && " · Tracking " + item.trackingNumber}</p>
              </div>
              {item.firstOfOrder && item.status === "Awaiting payment" &&
                <button className="border px-3 py-2 text-sm" disabled={!!paying} onClick={() => resumePayment(item.orderId)}>Continue payment</button>}
              {item.firstOfOrder && item.trackingLink && <a className="text-sm underline" href={item.trackingLink}
                target="_blank" rel="noopener noreferrer">Track shipment {item.trackingNumber}</a>}
              {item.firstOfOrder && item.paymentMethod !== "STRIPE" && ["Order Placed", "Packing"].includes(item.status) &&
                <button className="border px-3 text-sm" onClick={() => requestStatus(item.orderId, "Cancelled")}>Cancel order</button>}
              <button onClick={() => loadOrderData()} className="border px-4 py-2 text-sm font-medium rounded-sm">Refresh status</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default Orders;
