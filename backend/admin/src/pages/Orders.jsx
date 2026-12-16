import PropTypes from "prop-types";
import { useEffect, useState } from "react";
import axios from "axios";
import { backendUrl } from "../config";
import { toast } from "react-toastify";
import { ReturnRequests, TrackingEditor } from "../components/OrderFulfillment";
import { assets } from "../assets/assets";

const Orders = ({ token }) => {
  const [orders, setOrders] = useState([]);
  const [transitions, setTransitions] = useState({});
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [pending, setPending] = useState({});

  useEffect(() => {
    const controller = new AbortController();
    axios.post(backendUrl + "/api/order/list?page=" + page, {}, {
      headers: { token }, signal: controller.signal,
    }).then(({ data }) => {
      if (data.success) {
        setOrders(data.orders);
        setTransitions(data.transitions);
        setHasNext(data.hasNext);
      } else {
        toast.error(data.message);
      }
    }).catch((error) => {
      if (!axios.isCancel(error)) toast.error(error.response?.data?.message || error.message);
    });
    return () => controller.abort();
  }, [token, page]);

  const updateOrder = async (orderId, changes, path = "/api/order/status") => {
    setPending((current) => ({ ...current, [orderId]: true }));
    try {
      const { data } = await axios.post(backendUrl + path, { orderId, ...changes }, { headers: { token } });
      if (data.order) {
        setOrders((current) => current.map((order) => order._id === orderId ? data.order : order));
        toast.success("Order updated");
      } else {
        toast.error(data.message);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || error.message);
    } finally {
      setPending((current) => ({ ...current, [orderId]: false }));
    }
  };

  return (
    <div className="p-4 sm:p-6">
      <h3 className="text-xl sm:text-2xl font-semibold mb-6">Order Page</h3>
      <div className="space-y-4">
        {orders.map((order) => (
          <div
            key={order._id}
            className="border rounded-lg p-4 sm:p-6 bg-white shadow-md hover:shadow-lg transition-shadow flex flex-col lg:flex-row justify-between items-center gap-4"
          >
            {/* Left Section */}
            <div className="flex gap-4 items-start">
              <img
                src={assets.parcel_icon}
                alt="Parcel Icon"
                className="w-12 h-12 sm:w-16 sm:h-16 object-cover"
              />
              <div>
                <p className="font-medium text-gray-700 text-sm sm:text-base">
                  {order.items
                    .map(
                      (item) =>
                        `${item.name} x ${item.quantity} ${
                          item.size ? `(${[item.color, item.size].filter(Boolean).join(" / ")})` : ""
                        }`
                    )
                    .join(", ")}
                </p>
                <p className="font-semibold text-gray-800 mt-2">
                  {order.address.firstName} {order.address.lastName}
                </p>
                <div className="text-gray-600 text-sm">
                  <p>{order.address.street}</p>
                  <p>
                    {order.address.city}, {order.address.country},{" "}
                    {order.address.zipcode}
                  </p>
                  <p>{order.address.phone}</p>
                </div>
                <ReturnRequests order={order} disabled={pending[order._id]}
                  resolve={(changes) => updateOrder(order._id, changes, "/api/order/return/resolve")} />
                {order.exchanges?.map((exchange) => (
                  <div key={exchange.id} className="mt-3 rounded border p-2 text-sm">
                    <p>{order.items[exchange.line]?.name} · {exchange.status}</p>
                    <p>{[exchange.color, exchange.size].filter(Boolean).join(" / ")} × {exchange.quantity}</p>
                    <div className="mt-1 flex flex-wrap gap-2">
                      {(exchange.status === "Requested"
                        ? [["approve", "Confirm received and reserve replacement"], ["decline", "Decline"]]
                        : exchange.status === "Approved" ? [["ship", "Mark replacement shipped"]] : []).map(([action, label]) =>
                          <button key={action} className="border px-2 py-1" disabled={pending[order._id]}
                            onClick={() => updateOrder(order._id, { exchangeId: exchange.id, action }, "/api/order/exchange/resolve")}>{label}</button>)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
  
            {/* Right Section */}
            <div className="flex flex-col text-right items-end space-y-1">
              <p>
                <span className="font-medium text-gray-700">Items:</span>{" "}
                {order.items.length}
              </p>
              <p>
                <span className="font-medium text-gray-700">Method:</span>{" "}
                {order.paymentMethod}
              </p>
              <p>
                <span className="font-medium text-gray-700">Payment:</span>{" "}
                <span
                  className={`${
                    order.payment ? "text-green-500" : "text-red-500"
                  }`}
                >
                  {order.payment ? "Done" : "Pending"}
                </span>
              </p>
              <p>
                <span className="font-medium text-gray-700">Date:</span>{" "}
                {new Date(order.date).toLocaleDateString()}
              </p>
              <p className="font-semibold text-lg text-gray-900">
                {order.currency === "inr" ? "₹" : "$"}
                {order.amount}
              </p>
              <select
                className="mt-2 border rounded-md px-3 py-1 bg-gray-50 text-sm text-gray-700"
                aria-label="Order status"
                value={order.status}
                disabled={pending[order._id]}
                onChange={(event) => updateOrder(order._id, { status: event.target.value })}
              >
                <option>{order.status}</option>
                {(transitions[order.status] ?? []).filter((status) =>
                  (status !== "Cancelled" || order.paymentMethod !== "STRIPE") &&
                  (status !== "Return requested" || !order.returns?.some((entry) => entry.status !== "Declined"))).map((status) => <option key={status}>{status}</option>)}
              </select>
              {order.paymentMethod === "COD" && <label className="flex gap-2">
                <input type="checkbox" checked={order.payment} disabled={pending[order._id]}
                  onChange={(event) => updateOrder(order._id, { payment: event.target.checked })} />
                COD collected
              </label>}
              <TrackingEditor key={JSON.stringify([order.trackingNumber, order.trackingLink])} order={order}
                disabled={pending[order._id]} save={(fields) => updateOrder(order._id, fields)} />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-5 flex gap-4">
        <button disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
        <span>Page {page}</span>
        <button disabled={!hasNext} onClick={() => setPage(page + 1)}>Next</button>
      </div>
    </div>
  );
  
};

Orders.propTypes = { token: PropTypes.string.isRequired };

export default Orders;
