import { Link, useParams } from "react-router-dom";

const support = import.meta.env.VITE_SUPPORT_EMAIL;
const pages = {
  shipping: {
    title: "Shipping",
    detail: "The delivery fee and the full cash-on-delivery total are shown at checkout. Open your orders to see dispatch updates and a tracking number when one has been entered.",
  },
  returns: {
    title: "Returns and cancellations",
    detail: "Open My orders to cancel an eligible order or request a return after delivery. If you need help, have your order number ready when contacting support.",
  },
  privacy: {
    title: "Privacy",
    detail: "NEVER collects account details and the contact and delivery information you enter at checkout. This information is used to manage your account, deliver orders, and provide support. Your browser stores your guest cart and sign-in state.",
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
