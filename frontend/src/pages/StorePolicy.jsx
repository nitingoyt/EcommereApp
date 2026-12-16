import { Link, useParams } from "react-router-dom";

const support = import.meta.env.VITE_SUPPORT_EMAIL;
const pages = {
  shipping: {
    title: "Shipping",
    detail: "Check an Indian PIN code on a product page for an estimated delivery window and fee. Checkout confirms the fee for your address. Open your order or your private guest order link for dispatch updates and carrier tracking.",
  },
  returns: {
    title: "Returns and cancellations",
    detail: "Open My orders to cancel an eligible order. After delivery, use the item’s return action in My orders or follow your private guest order link. Have your order number ready if you contact support.",
  },
  privacy: {
    title: "Privacy",
    detail: "NEVER collects account details and the contact and delivery information you enter at checkout. This information is used to manage your account, deliver orders, and provide support. Your browser stores your guest cart and sign-in state. NEVER uses a random browser-session identifier to count product views, cart additions, and checkout starts. Storefront activity records are retained for 90 days.",
  },
};

export default function StorePolicy() {
  const { section } = useParams();
  const policy = Object.hasOwn(pages, section) ? pages[section] : null;
  if (!policy) return <p className="py-10">This page could not be found.</p>;
  return <section className="max-w-2xl border-t py-10">
    <h1 className="prata-regular text-3xl">{policy.title}</h1>
    <p className="mt-4 leading-relaxed">{policy.detail}</p>
    {support ? <a className="mt-5 inline-block underline" href={"mailto:" + support}>Contact support</a>
      : <Link className="mt-5 inline-block underline" to="/contact">Shopping help</Link>}
  </section>;
}
