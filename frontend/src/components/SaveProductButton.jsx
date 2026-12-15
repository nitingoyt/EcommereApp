import { useContext } from "react";
import PropTypes from "prop-types";
import { ShopContext } from "../context/ShopContext";

export default function SaveProductButton({ id, name, compact = false }) {
  const { savedIds, toggleSaved } = useContext(ShopContext);
  const saved = savedIds.includes(id);
  return (
    <button type="button" aria-label={saved ? name + " saved to wishlist" : "Save " + name + " to wishlist"}
      aria-pressed={saved} onClick={() => toggleSaved(id)}
      className={compact
        ? "absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-full bg-white text-xl shadow-sm hover:bg-stone-100"
        : "rounded border border-stone-300 px-4 py-3 text-sm hover:bg-stone-50"}>
      {compact ? <span aria-hidden="true">{saved ? "♥" : "♡"}</span> : saved ? "♥ Saved to wishlist" : "♡ Save to wishlist"}
    </button>
  );
}

SaveProductButton.propTypes = {
  id: PropTypes.string.isRequired,
  name: PropTypes.string.isRequired,
  compact: PropTypes.bool,
};
