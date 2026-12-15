import { assets } from "../assets/assets";

export default function OurPolicy() {
  return (
    <div className="grid gap-8 border-y py-10 text-center text-sm text-stone-700 sm:grid-cols-3">
      <div>
        <img src={assets.quality_icon} alt="" className="mx-auto mb-3 w-9" />
        <p className="font-medium">Find your size</p>
        <p className="mt-1 text-stone-600">Check available sizes on each product page.</p>
      </div>
      <div>
        <img src={assets.exchange_icon} alt="" className="mx-auto mb-3 w-9" />
        <p className="font-medium">Cash on delivery</p>
        <p className="mt-1 text-stone-600">The checkout shows the full total, including delivery.</p>
      </div>
      <div>
        <img src={assets.support_img} alt="" className="mx-auto mb-3 w-9" />
        <p className="font-medium">Track your order</p>
        <p className="mt-1 text-stone-600">Sign in to see order updates in your account.</p>
      </div>
    </div>
  );
}
