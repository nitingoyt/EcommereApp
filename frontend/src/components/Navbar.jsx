import { Link, NavLink, useNavigate } from "react-router-dom";
import { useContext, useEffect, useState } from "react";
import axios from "axios";
import { toast } from "react-toastify";
import { assets } from "../assets/assets";
import { ShopContext } from "../context/ShopContext";
import { adminUrl, backendUrl } from "../config";

const categories = [
  ["/", "Home"],
  ["/collection", "Collection"],
  ["/about", "About"],
  ["/contact", "Help"],
];

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [admin, setAdmin] = useState(false);
  const { setShowSearch, getCartCount, savedIds, token, setToken } = useContext(ShopContext);
  const navigate = useNavigate();

  useEffect(() => {
    const controller = new AbortController();
    const checkSession = () => {
      axios.get(backendUrl + "/api/user/session", {
        withCredentials: true, signal: controller.signal,
      }).then(({ data }) => setAdmin(data.admin)).catch(() => {});
    };
    checkSession();
    window.addEventListener("focus", checkSession);
    window.addEventListener("pageshow", checkSession);
    return () => {
      controller.abort();
      window.removeEventListener("focus", checkSession);
      window.removeEventListener("pageshow", checkSession);
    };
  }, [token]);

  async function signOut() {
    try {
      if (admin) await axios.post(backendUrl + "/api/user/admin/logout", {}, { withCredentials: true });
      setAdmin(false);
      setAccountOpen(false);
      setToken("");
      navigate("/login");
    } catch {
      toast.error("Could not sign out. Try again.");
    }
  }

  return (
    <header className="relative flex flex-wrap items-center justify-between gap-4 py-5">
      <Link to="/" aria-label="NEVER home">
        <img src={assets.logo} className="w-28 sm:w-36" alt="NEVER" />
      </Link>
      <nav aria-label="Main" className="hidden gap-6 text-sm text-stone-800 sm:flex">
        {categories.map(([to, label]) => (
          <NavLink key={to} to={to} end className={({ isActive }) => isActive ? "font-semibold underline underline-offset-4" : "hover:underline"}>
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="flex items-center gap-4 sm:gap-5">
        <button type="button" aria-label="Search products" onClick={() => {
          setShowSearch(true);
          navigate("/collection");
        }}>
          <img className="w-5" src={assets.search_icon} alt="" />
        </button>
        <div className="relative">
          {token || admin ? (
            <button type="button" aria-label="Account" aria-expanded={accountOpen} onClick={() => setAccountOpen(!accountOpen)}>
              <img className="w-5" src={assets.profile_icon} alt="" />
            </button>
          ) : (
            <Link to="/login" aria-label="Sign in"><img className="w-5" src={assets.profile_icon} alt="" /></Link>
          )}
          {(token || admin) && accountOpen && (
            <div className="absolute right-0 top-8 z-20 flex w-36 flex-col gap-3 border bg-white p-4 text-sm shadow">
              {admin && <a href={adminUrl}>Admin panel</a>}
              {token && <Link to="/orders" onClick={() => setAccountOpen(false)}>My orders</Link>}
              <button type="button" className="text-left" onClick={signOut}>Sign out</button>
            </div>
          )}
        </div>
        <Link to="/wishlist" className="text-2xl leading-none" aria-label={`Wishlist, ${savedIds.length} saved styles`}>
          <span aria-hidden="true">{savedIds.length ? "♥" : "♡"}</span>
        </Link>
        <Link to="/cart" className="relative" aria-label={`Cart, ${getCartCount()} items`}>
          <img src={assets.cart_icon} className="w-5" alt="" />
          <span className="absolute -bottom-1 -right-2 rounded-full bg-stone-900 px-1 text-[10px] text-white">
            {getCartCount()}
          </span>
        </Link>
        <button type="button" aria-label="Menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)} className="sm:hidden">
          <img src={assets.menu_icon} alt="" className="w-5" />
        </button>
      </div>
      {menuOpen && (
        <nav aria-label="Mobile" className="flex w-full flex-col gap-3 border-t pt-4 sm:hidden">
          {categories.map(([to, label]) => (
            <NavLink key={to} to={to} onClick={() => setMenuOpen(false)}>{label}</NavLink>
          ))}
        </nav>
      )}
    </header>
  );
}
