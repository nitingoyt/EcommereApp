import { Link } from "react-router-dom";
import { assets } from "../assets/assets";

export default function Hero() {
  return (
    <section className="grid overflow-hidden bg-[#f4f0eb] sm:grid-cols-2">
      <div className="flex flex-col items-start justify-center px-8 py-12 sm:px-10 lg:px-16">
        <p className="mb-4 text-sm font-medium uppercase tracking-widest text-stone-600">The NEVER collection</p>
        <h1 className="prata-regular text-4xl leading-tight text-stone-900 lg:text-6xl">
          Everyday layers
        </h1>
        <p className="mt-4 max-w-sm text-stone-700">Soft tees, easy trousers, and jackets to wear on repeat.</p>
        <Link to="/collection" className="mt-7 inline-flex bg-stone-900 px-6 py-3 text-sm font-medium text-white hover:bg-stone-700">
          Shop collection
        </Link>
      </div>
      <img src={assets.hero_img} alt="" className="h-full max-h-[34rem] w-full object-cover" />
    </section>
  );
}
