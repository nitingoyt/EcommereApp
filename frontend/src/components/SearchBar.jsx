import { useContext } from "react";
import { useLocation } from "react-router-dom";
import { ShopContext } from "../context/ShopContext";
import { assets } from "../assets/assets";

export default function SearchBar() {
  const { search, setSearch, showSearch, setShowSearch } = useContext(ShopContext);
  const { pathname } = useLocation();
  if (!showSearch || pathname !== "/collection") return null;

  return (
    <div role="search" className="flex items-center justify-center gap-4 border-y bg-stone-50 px-4 py-3">
      <input
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        className="w-full max-w-xl rounded-full border bg-white px-5 py-2 text-sm"
        type="search"
        aria-label="Search products"
        placeholder="Search the collection"
      />
      <button type="button" onClick={() => setShowSearch(false)} aria-label="Close search">
        <img className="w-3" src={assets.cross_icon} alt="" />
      </button>
    </div>
  );
}
