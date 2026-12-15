import { Link } from "react-router-dom";
import { assets } from "../assets/assets";

export default function Footer() {
  return (
    <footer className="mt-16 border-t py-8 text-sm text-stone-700">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <Link to="/" aria-label="NEVER home">
          <img src={assets.logo} alt="NEVER" className="w-28" />
        </Link>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-3">
          <Link to="/collection" className="hover:underline">Shop</Link>
          <Link to="/about" className="hover:underline">About</Link>
          <Link to="/orders" className="hover:underline">Order status</Link>
          <Link to="/info/shipping" className="hover:underline">Shipping</Link>
          <Link to="/info/returns" className="hover:underline">Returns</Link>
          <Link to="/info/privacy" className="hover:underline">Privacy</Link>
          <Link to="/contact" className="hover:underline">Help</Link>
        </nav>
        <p className="shrink-0">© {new Date().getFullYear()} NEVER</p>
      </div>
    </footer>
  );
}
