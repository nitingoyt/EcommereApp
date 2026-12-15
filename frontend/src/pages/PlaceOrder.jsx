import { useContext, useEffect, useRef, useState } from "react";
import { Navigate } from "react-router-dom";
import Title from "../components/Title";
import CartTotal from "../components/CartTotal";
import { ShopContext } from "../context/ShopContext";
import axios from "axios";
import { toast } from "react-toastify";

const PlaceOrder = () => {
  const { navigate, backendUrl, currency, token, setToken, cartLines, cartReady, catalogStatus, setCartItems, getCartAmount, delivery_fee } = useContext(ShopContext);
  const [submitting, setSubmitting] = useState(false);
  const [canRetry, setCanRetry] = useState(false);
  const checkout = useRef(null);
  const [quote, setQuote] = useState(null);
  const [discount, setDiscount] = useState(0);
  const [promoCode, setPromoCode] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("COD");
  const [online, setOnline] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    axios.get(backendUrl + "/api/payment-methods", { signal: controller.signal })
      .then(({ data }) => setOnline(data.online)).catch(() => {});
    return () => controller.abort();
  }, [backendUrl]);
  const canCheckout = cartReady && catalogStatus === "ready" && cartLines.length > 0 && cartLines.every((line) => line.available && line.inStock);

  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    street: "",
    city: "",
    state: "",
    zipcode: "",
    country: "",
    phone: "",
  });

  const resetQuote = () => {
    checkout.current = null;
    setQuote(null);
    setDiscount(0);
  };

  const onChangeHandler = (e) => {
    if (submitting || canRetry) return;
    resetQuote();
    const name = e.target.name;
    const value = e.target.value;

    setFormData((data) => ({ ...data, [name]: value }));
  };

  const submitCheckout = async (quoteOnly = false) => {
    if (submitting || (!canCheckout && !canRetry)) return;

    if (!checkout.current) {
      checkout.current = {
        checkoutId: crypto.randomUUID(),
        expectedTotalCents: Math.round((getCartAmount() + delivery_fee) * 100),
        address: formData,
        promoCode,
        paymentMethod,
        items: cartLines.map(({ itemId, size, quantity }) => ({ _id: itemId, size, quantity })),
      };
    }
    setSubmitting(true);
    try {
      const { data } = await axios.post(backendUrl + "/api/order/place", { ...checkout.current, quoteOnly }, {
        headers: { token },
      });
      if (!data.success) {
        checkout.current = null;
        setCanRetry(false);
        setQuote(null);
        toast.error(data.message);
        return;
      }
      if (quoteOnly) {
        checkout.current.expectedTotalCents = data.quote;
        setDiscount(data.discountCents ?? 0);
        setQuote(data.quote);
        return;
      }
      setCartItems(data.cartData ?? {});
      if (data.paymentPending) toast.info("Your order is saved. Continue payment from Orders.");
      if (data.paymentUrl) {
        window.location.assign(data.paymentUrl);
        return;
      }
      navigate("/orders", { replace: true });
    } catch (error) {
      if (error.response?.data?.paymentSetupFailed) {
        resetQuote();
        setCanRetry(false);
      } else if (error.response?.status === 409 && Number.isSafeInteger(error.response.data.quote)) {
        const total = error.response.data.quote;
        checkout.current.expectedTotalCents = total;
        checkout.current.checkoutId = crypto.randomUUID();
        setQuote(total);
        setDiscount(error.response.data.discountCents ?? 0);
        setCanRetry(false);
      } else {
        setCanRetry(!quoteOnly && (!error.response || error.response.status >= 500));
      }
      if (error.response?.status === 401) setToken("");
      toast.error(error.response?.data?.message || error.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (!token) return <Navigate to="/login" state={{ next: "/place-order" }} replace />;

  return (
    <form
      onSubmit={(event) => { event.preventDefault(); submitCheckout(); }}
      className="flex flex-col sm:flex-row justify-between gap-4 pt-5 sm:pt-14 min-h-[80vh] border-t"
    >
      {/* ------------Left Side-------------- */}
      <div className="flex flex-col gap-4 w-full sm:max-w-[480px]">
        <div className="text-xl sm:text-2xl my-3">
          <Title text1={"DELIVERY"} text2={"INFORMATION"} />
        </div>
        <div className="flex gap-3">
          <input
            required
            onChange={onChangeHandler}
            name="firstName"
            value={formData.firstName}
            className="border border-gray-300 rounded py-1.5 px-3.5 w-full"
            type="text"
            placeholder="First name"
          />
          <input
            required
            onChange={onChangeHandler}
            name="lastName"
            value={formData.lastName}
            className="border border-gray-300 rounded py-1.5 px-3.5 w-full"
            type="text"
            placeholder="Last name"
          />
        </div>
        <input
          required
          onChange={onChangeHandler}
          name="email"
          value={formData.email}
          className="border border-gray-300 rounded py-1.5 px-3.5 w-full"
          type="email"
          placeholder="Email Address"
        />
        <input
          required
          onChange={onChangeHandler}
          name="street"
          value={formData.street}
          className="border border-gray-300 rounded py-1.5 px-3.5 w-full"
          type="text"
          placeholder="Street Address"
        />
        <div className="flex gap-3">
          <input
            required
            onChange={onChangeHandler}
            name="city"
            value={formData.city}
            className="border border-gray-300 rounded py-1.5 px-3.5 w-full"
            type="text"
            placeholder="City "
          />
          <input
            required
            onChange={onChangeHandler}
            name="state"
            value={formData.state}
            className="border border-gray-300 rounded py-1.5 px-3.5 w-full"
            type="text"
            placeholder="State"
          />
        </div>
        <div className="flex gap-3">
          <input
            required
            onChange={onChangeHandler}
            name="zipcode"
            value={formData.zipcode}
            className="border border-gray-300 rounded py-1.5 px-3.5 w-full"
            type="text"
            placeholder="Zipcode"
          />
          <input
            required
            onChange={onChangeHandler}
            name="country"
            value={formData.country}
            className="border border-gray-300 rounded py-1.5 px-3.5 w-full"
            type="text"
            placeholder="Country"
          />
        </div>
        <input
          required
          onChange={onChangeHandler}
          name="phone"
          value={formData.phone}
          className="border border-gray-300 rounded py-1.5 px-3.5 w-full"
          type="tel"
          placeholder="Phone Number"
        />
      </div>
      {/* --------Right Side--------- */}
      <div className="mt-8">
        <div className="mt-8 min-w-80">
          {quote === null ? <CartTotal /> : (
            <p role="status" className="border p-3">
              Updated total including delivery <strong>{currency}{(quote / 100).toFixed(2)}</strong>
              {discount > 0 && <span className="block">Offer savings {currency}{(discount / 100).toFixed(2)}</span>}
            </p>
          )}
        </div>
        <div className="mt-12">
          <Title text1="PAYMENT" text2="METHOD" />
          <label className="mt-2 flex gap-2 border p-3">
            <input type="radio" name="payment" checked={paymentMethod === "COD"} disabled={submitting || canRetry}
              onChange={() => { resetQuote(); setPaymentMethod("COD"); }} />Cash on delivery
          </label>
          {online && <label className="mt-2 flex gap-2 border p-3">
            <input type="radio" name="payment" checked={paymentMethod === "STRIPE"} disabled={submitting || canRetry}
              onChange={() => { resetQuote(); setPaymentMethod("STRIPE"); }} />Pay online with Stripe
          </label>}
          <label className="mt-4 block">Offer code
            <input className="ml-2 border p-2" maxLength={24} disabled={submitting || canRetry} value={promoCode}
              onChange={(event) => { resetQuote(); setPromoCode(event.target.value.toUpperCase()); }} />
          </label>
          <button type="button" className="mt-2 underline" disabled={submitting || canRetry || !canCheckout}
            onClick={(event) => { if (event.currentTarget.form.reportValidity()) submitCheckout(true); }}>Preview total</button>
          {canRetry && <p className="mt-3 text-sm">Retry to confirm the same order.</p>}
          {cartReady && !canCheckout && !canRetry && <p className="mt-3 text-sm">Add available items to your cart to place an order.</p>}
        </div>
        <div className="w-full text-end mt-8 ">
          <button
            type="submit"
            disabled={submitting || (!canCheckout && !canRetry)}
            className="bg-black text-white px-16 py-3 text-sm disabled:opacity-50"
          >
            {submitting ? "PLACING ORDER…" : canRetry ? "RETRY ORDER" : quote !== null ? "CONFIRM UPDATED TOTAL" : paymentMethod === "STRIPE" ? "CONTINUE TO PAYMENT" : "PLACE ORDER"}
          </button>
        </div>
      </div>
    </form>
  );
};

export default PlaceOrder;
