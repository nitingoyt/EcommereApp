import { Link } from "react-router-dom";
import { assets } from "../assets/assets";

export default function About() {
  return (
    <section className="grid items-center gap-8 border-t pt-10 md:grid-cols-2 md:gap-14">
      <img className="w-full object-cover" src={assets.about_img} alt="" />
      <div>
        <h1 className="prata-regular text-4xl text-stone-900">About NEVER</h1>
        <p className="mt-5 text-stone-700">
          NEVER is a clothing store for everyday dressing. The collection brings together easy tees, relaxed trousers, denim, and layers for women, men, and kids.
        </p>
        <p className="mt-4 text-stone-700">
          Start with a category, then check the product details and available sizes on each product page.
        </p>
        <Link to="/collection" className="mt-6 inline-block border border-stone-900 px-5 py-2 text-sm hover:bg-stone-100">
          Browse the collection
        </Link>
      </div>
    </section>
  );
}
