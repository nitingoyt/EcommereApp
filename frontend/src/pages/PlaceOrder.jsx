import { useContext, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import Title from "../components/Title";
import CartTotal from "../components/CartTotal";
import { ShopContext } from "../context/ShopContext";
import { deliveryDateLabel } from "../delivery";
import { trackShopEvent } from "../shopAnalytics";

const deliveryFields = [
  ["firstName", "First name", "given-name"], ["lastName", "Last name", "family-name"],
  ["email", "Email", "email", "email"], ["street", "Street address", "street-address"],
  ["city", "City", "address-level2"], ["state", "State / region", "address-level1"],
  ["zipcode", "Postal / PIN code", "postal-code"], ["country", "Country", "country-name"],
  ["phone", "Phone number", "tel", "tel"],
];
const emptyAddress = Object.fromEntries(deliveryFields.map(([key]) => [key, ""]));

export default function PlaceOrder() {
  const { navigate, backendUrl, token, setToken, cartLines, cartReady, catalogStatus, setCartItems,
    clearGuestCart, getCartAmount } = useContext(ShopContext);
  const [submitting, setSubmitting] = useState(false);
  const [canRetry, setCanRetry] = useState(false);
  const checkout = useRef(null);
  const [quote, setQuote] = useState(null);
  const [promoCode, setPromoCode] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("COD");
  const [online, setOnline] = useState(false);
  const [addresses, setAddresses] = useState([]);
  const [selectedAddress, setSelectedAddress] = useState("");
  const [saveAddress, setSaveAddress] = useState(false);
  const [formData, setFormData] = useState(emptyAddress);
  const [retryDelivery, setRetryDelivery] = useState(0);
  const [delivery, setDelivery] = useState(null);
  const deliveryKey = JSON.stringify([formData.country.trim(), formData.zipcode.trim()]);
  const currentDelivery = delivery?.key === deliveryKey ? delivery.result : null;
  const hasItems = cartReady && catalogStatus === "ready" && cartLines.length > 0 &&
    cartLines.every((line) => line.available && line.inStock);
  const canCheckout = hasItems && Number.isSafeInteger(currentDelivery?.feeCents);

  useEffect(() => {
    const controller = new AbortController();
    axios.get(backendUrl + "/api/payment-methods", { signal: controller.signal })
      .then(({ data }) => setOnline(data.online)).catch(() => {});
    if (token) axios.get(backendUrl + "/api/user/addresses", { headers: { token }, signal: controller.signal })
      .then(({ data }) => setAddresses(data.addresses)).catch(() => {});
    return () => controller.abort();
  }, [backendUrl, token]);

  useEffect(() => {
    const [country, postalCode] = JSON.parse(deliveryKey);
    if (!country || !postalCode) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      axios.get(backendUrl + "/api/delivery/quote", { params: { country, postalCode }, signal: controller.signal, timeout: 8000 })
        .then(({ data }) => setDelivery({ key: deliveryKey, result: data }))
        .catch((error) => {
          if (!axios.isCancel(error)) setDelivery({
            key: deliveryKey, result: { message: error.response?.data?.message ?? "Could not check delivery. Try again.",
              canRetry: !error.response || error.response.status >= 500 },
          });
        });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [backendUrl, deliveryKey, retryDelivery]);

  useEffect(() => { if (hasItems) trackShopEvent("checkout_start"); }, [hasItems]);

  function resetQuote() {
    checkout.current = null;
    setQuote(null);
  }

  function selectAddress(id) {
    const saved = addresses.find((address) => address.id === id);
    setSelectedAddress(id);
    if (saved) setFormData(Object.fromEntries(deliveryFields.map(([key]) => [key, saved[key] ?? ""])));
    resetQuote();
  }

  async function deleteAddress() {
    try {
      const { data } = await axios.delete(backendUrl + "/api/user/addresses/" + selectedAddress, { headers: { token } });
      setAddresses(data.addresses);
      setSelectedAddress("");
    } catch {
      toast.error("Could not remove that address.");
    }
  }

  async function submitCheckout(quoteOnly = false) {
    if (submitting || (!canCheckout && !canRetry)) return;
    if (!checkout.current) {
      checkout.current = {
        checkoutId: crypto.randomUUID(),
        ...(!token && { guestKey: crypto.randomUUID() }),
        expectedTotalCents: Math.round(getCartAmount() * 100) + currentDelivery.feeCents,
        address: formData, promoCode, paymentMethod, saveAddress,
        items: cartLines.map(({ itemId, size, quantity }) => ({ _id: itemId, size, quantity })),
      };
    }
    setSubmitting(true);
    try {
      const path = token ? "/api/order/place" : "/api/order/guest/place";
      const { data } = await axios.post(backendUrl + path, { ...checkout.current, quoteOnly }, { headers: token ? { token } : {} });
      if (!data.success) {
        resetQuote();
        setCanRetry(false);
        toast.error(data.message);
        return;
      }
      if (quoteOnly) {
        checkout.current.expectedTotalCents = data.quote;
        setQuote({ total: data.quote, discount: data.discountCents ?? 0, delivery: data.delivery });
        return;
      }
      if (data.guestPath) {
        clearGuestCart();
        try { sessionStorage.setItem("neverRecentGuestOrder", data.guestPath); } catch { /* The current link still works. */ }
      } else {
        setCartItems(data.cartData ?? {});
      }
      if (data.paymentPending) toast.info("Your order is saved. Continue payment from the order page.");
      if (data.paymentUrl) window.location.assign(data.paymentUrl);
      else navigate(data.guestPath ?? "/orders", { replace: true });
    } catch (error) {
      const data = error.response?.data;
      if (data?.paymentSetupFailed) {
        resetQuote();
        setCanRetry(false);
      } else if (error.response?.status === 409 && Number.isSafeInteger(data.quote)) {
        checkout.current.expectedTotalCents = data.quote;
        checkout.current.checkoutId = crypto.randomUUID();
        setQuote({ total: data.quote, discount: data.discountCents ?? 0, delivery: data.delivery });
        setCanRetry(false);
      } else {
        setCanRetry(!quoteOnly && (!error.response || error.response.status >= 500));
      }
      if (error.response?.status === 401) setToken("");
      toast.error(data?.message || error.message);
    } finally {
      setSubmitting(false);
    }
  }

  const shipping = quote?.delivery ?? currentDelivery;
  return (
    <form onSubmit={(event) => { event.preventDefault(); void submitCheckout(); }}
      className="grid gap-8 border-t py-8 md:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
      <section>
        <Title text1="DELIVERY" text2="INFORMATION" />
        {!token && <p className="mb-4 text-sm">Checking out as a guest. <Link className="underline" to="/login" state={{ next: "/place-order" }}>Sign in</Link> to use saved addresses.</p>}
        <fieldset disabled={submitting || canRetry} className="space-y-4">
          {token && addresses.length > 0 && <div className="flex flex-wrap items-end gap-2">
            <label className="text-sm">Saved addresses
              <select value={selectedAddress} onChange={(event) => selectAddress(event.target.value)} className="block border p-2">
                <option value="">Choose an address</option>
                {addresses.map((address) => <option key={address.id} value={address.id}>{address.street}, {address.city} {address.zipcode}</option>)}
              </select>
            </label>
            {selectedAddress && <button type="button" className="text-sm underline" onClick={deleteAddress}>Remove saved address</button>}
          </div>}
          <div className="grid gap-3 sm:grid-cols-2">
            {deliveryFields.map(([key, label, autoComplete, type = "text"]) => (
              <label key={key} className={"text-sm " + (["email", "street", "phone"].includes(key) ? "sm:col-span-2" : "")}>
                {label}
                <input className="mt-1 block w-full rounded border p-2" required maxLength={200} name={key} type={type}
                  autoComplete={autoComplete} value={formData[key]} onChange={(event) => {
                    setFormData({ ...formData, [key]: event.target.value });
                    setSelectedAddress("");
                    resetQuote();
                  }} />
              </label>
            ))}
          </div>
          {token && <label className="flex gap-2 text-sm">
            <input type="checkbox" checked={saveAddress} onChange={(event) => { setSaveAddress(event.target.checked); resetQuote(); }} />
            Save this address for next time
          </label>}
        </fieldset>
      </section>
      <section>
        <CartTotal delivery={shipping} confirmedTotal={quote?.total} discount={quote?.discount} />
        {shipping?.minDays && <p className="mt-2 text-sm" role="status">Estimated delivery {deliveryDateLabel(shipping)}.</p>}
        {currentDelivery?.message && <p className="mt-2 text-sm text-red-700" role="status">
          {currentDelivery.message}
          {currentDelivery.canRetry && <button type="button" className="ml-2 underline"
            onClick={() => { setDelivery(null); setRetryDelivery((attempt) => attempt + 1); }}>Retry</button>}
        </p>}
        {formData.country && formData.zipcode && !currentDelivery && <p className="mt-2 text-sm" role="status">Checking delivery…</p>}
        <fieldset disabled={submitting || canRetry} className="mt-5 space-y-2">
          <legend className="font-medium">Payment method</legend>
          {[["COD", "Cash on delivery"], ...(online ? [["STRIPE", "Pay online with Stripe"]] : [])].map(([value, label]) => (
            <label key={value} className="flex gap-2 border p-3">
              <input type="radio" name="payment" checked={paymentMethod === value}
                onChange={() => { resetQuote(); setPaymentMethod(value); }} />{label}
            </label>
          ))}
          <label className="block text-sm">Offer code
            <input className="ml-2 border p-2" maxLength={24} value={promoCode}
              onChange={(event) => { resetQuote(); setPromoCode(event.target.value.toUpperCase()); }} />
          </label>
          <button type="button" className="text-sm underline disabled:opacity-50" disabled={!canCheckout}
            onClick={(event) => { if (event.currentTarget.form.reportValidity()) void submitCheckout(true); }}>Preview total</button>
        </fieldset>
        {canRetry && <p className="mt-3 text-sm">Retry to confirm the same order.</p>}
        {cartReady && !hasItems && <p className="mt-3 text-sm">Add available items to your cart to place an order.</p>}
        <button className="mt-5 w-full bg-black px-5 py-3 text-sm text-white disabled:opacity-50" disabled={submitting || (!canCheckout && !canRetry)}>
          {submitting ? "PLACING ORDER…" : canRetry ? "RETRY ORDER" : paymentMethod === "STRIPE" ? "CONTINUE TO PAYMENT" : "PLACE ORDER"}
        </button>
      </section>
    </form>
  );
}
