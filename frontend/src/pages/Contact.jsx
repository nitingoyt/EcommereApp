import { Link } from "react-router-dom";
import { assets } from "../assets/assets";

export default function Contact() {
  const support = import.meta.env.VITE_SUPPORT_EMAIL;
  return (
    <section className="grid items-center gap-8 border-t pt-10 md:grid-cols-2 md:gap-14">
      <img className="w-full object-cover" src={assets.contact_img} alt="" />
      <div>
        <h1 className="prata-regular text-4xl text-stone-900">NEVER customer care</h1>
        <p className="mt-5 text-stone-700">
          Find your order status, tracking details, and available cancellation or return options under My orders.
          Shipping charges are shown at checkout before you confirm your order.
        </p>
        {support && <a className="mt-5 block underline" href={"mailto:" + support}>Contact support</a>}
        <Link to="/orders" className="mt-6 inline-block border border-stone-900 px-5 py-2 text-sm hover:bg-stone-100">
          View your orders
        </Link>
      </div>
    </section>
  );
}
