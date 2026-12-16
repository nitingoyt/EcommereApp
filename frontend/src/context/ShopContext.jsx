import { createContext, useCallback, useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import { toast } from "react-toastify";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { trackShopEvent } from "../shopAnalytics";
import { backendUrl } from "../config";

const ShopContext = createContext();
const initialCurrency = import.meta.env.VITE_STORE_CURRENCY === "inr" ? "₹" : "$";
const guestKey = "neverGuestCart";
const wishlistKey = "neverWishlist";

function readWishlist() {
  try {
    const ids = JSON.parse(localStorage.getItem(wishlistKey));
    return Array.isArray(ids) ? [...new Set(ids.filter((id) => /^[a-f0-9]{24}$/i.test(id)))] : [];
  } catch {
    return [];
  }
}


function readGuest() {
  try {
    return JSON.parse(localStorage.getItem(guestKey)) ?? {};
  } catch {
    return {};
  }
}

const ShopContextProvider = ({ children }) => {
  const [savedIds, setSavedIds] = useState(readWishlist);
  useEffect(() => {
    try {
      localStorage.setItem(wishlistKey, JSON.stringify(savedIds));
    } catch {
      // Storage restrictions should not prevent saving styles for this visit.
    }
  }, [savedIds]);

  const toggleSaved = (id) => {
    setSavedIds((ids) => ids.includes(id) ? ids.filter((item) => item !== id) : [id, ...ids]);
  };
  const [search, setSearch] = useState("");
  const [showSearch, setShowSearch] = useState(true);
  const [cartItems, setCartItems] = useState(() => readGuest().cart ?? {});
  const [currency, setCurrency] = useState(initialCurrency);
  const [products, setProducts] = useState([]);
  const [cartProducts, setCartProducts] = useState([]);
  const [catalogStatus, setCatalogStatus] = useState("loading");
  const [token, setSessionToken] = useState(() => localStorage.getItem("token") || "");
  const [cartReady, setCartReady] = useState(!token);
  const sessionToken = useRef(token);
  const guestCart = useRef(cartItems);
  const mergeId = useRef(readGuest().id);
  const cartRequests = useRef(Promise.resolve());
  const navigate = useNavigate();

  const setToken = useCallback((nextToken) => {
    sessionToken.current = nextToken;
    if (nextToken) localStorage.setItem("token", nextToken);
    else localStorage.removeItem("token");
    setCartReady(!nextToken);
    setCartItems(guestCart.current);
    setSessionToken(nextToken);
  }, []);

  const cartRequest = useCallback((action, data, requestToken) => {
    const request = cartRequests.current.then(async () => {
      if (sessionToken.current !== requestToken) return false;
      try {
        const response = await axios.post(backendUrl + "/api/cart/" + action, data, {
          headers: { token: requestToken },
        });
        if (sessionToken.current !== requestToken) return false;
        if (!response.data.success) {
          toast.error(response.data.message);
          return false;
        }
        setCartItems(response.data.cartData ?? {});
        return true;
      } catch (error) {
        if (sessionToken.current !== requestToken) return false;
        if (error.response?.status === 401) setToken("");
        toast.error(error.response?.data?.message || error.message);
        return false;
      }
    });
    cartRequests.current = request;
    return request;
  }, [setToken]);

  useEffect(() => {
    const controller = new AbortController();
    let retry;
    const loadCatalog = async () => {
      try {
        const { data } = await axios.get(backendUrl + "/api/product/list", { signal: controller.signal, params: { page: 1, limit: 12 } });
        if (!data.success) throw new Error(data.message);
        setProducts(data.products);
        if (data.currency) setCurrency(data.currency === "inr" ? "₹" : "$");
        setCatalogStatus(data.demoPreview ? "demo" : "ready");
        if (data.demoPreview) retry = setTimeout(loadCatalog, 20000);
      } catch (error) {
        if (axios.isCancel(error)) return;
        setCatalogStatus((status) => status === "demo" ? status : "error");
        retry = setTimeout(loadCatalog, 20000);
      }
    };
    loadCatalog();
    return () => {
      controller.abort();
      clearTimeout(retry);
    };
  }, []);

  useEffect(() => {
    if (!token || catalogStatus !== "ready") return;
    const cart = guestCart.current;
    const hasGuestItems = Object.keys(cart).length > 0;
    cartRequest(hasGuestItems ? "merge" : "get", hasGuestItems ? { cartItems: cart, mergeId: mergeId.current } : {}, token)
      .then((success) => {
        if (sessionToken.current !== token) return;
        if (success && hasGuestItems) {
          guestCart.current = {};
          mergeId.current = null;
          localStorage.removeItem(guestKey);
        }
        setCartReady(success);
      });
  }, [cartRequest, catalogStatus, token]);

  const clearGuestCart = () => {
    guestCart.current = {};
    mergeId.current = null;
    try { localStorage.removeItem(guestKey); } catch { /* The in-memory cart is cleared. */ }
    setCartItems({});
  };

  const updateGuestQuantity = (itemId, size, quantity) => {
    const sizes = { ...guestCart.current[itemId] };
    if (quantity > 0) sizes[size] = quantity;
    else delete sizes[size];
    guestCart.current = { ...guestCart.current };
    if (Object.keys(sizes).length) guestCart.current[itemId] = sizes;
    else delete guestCart.current[itemId];
    mergeId.current = crypto.randomUUID();
    localStorage.setItem(guestKey, JSON.stringify({ cart: guestCart.current, id: mergeId.current }));
    setCartItems(guestCart.current);
  };

  const addToCart = async (itemId, size, stock) => {
    if (!size) {
      toast.error("Select a product size");
      return false;
    }
    if (token) {
      const added = await cartRequest("add", { itemId, size }, token);
      if (added) trackShopEvent("add_to_cart", itemId);
      return added;
    }
    const quantity = (guestCart.current[itemId]?.[size] ?? 0) + 1;
    if (quantity > stock) {
      toast.error("Your cart already contains all available units in that size.");
      return false;
    }
    updateGuestQuantity(itemId, size, quantity);
    trackShopEvent("add_to_cart", itemId);
    return true;
  };

  const updateQuantity = (itemId, size, quantity) => {
    if (!Number.isSafeInteger(quantity) || quantity < 0) return;
    if (token) return cartRequest("update", { itemId, size, quantity }, token);
    updateGuestQuantity(itemId, size, quantity);
  };

  const cartIds = Object.keys(cartItems).sort().join(",");
  useEffect(() => {
    if (!cartIds || !["ready", "demo"].includes(catalogStatus)) return;
    const controller = new AbortController();
    const ids = cartIds.split(",");
    const batches = Array.from({ length: Math.ceil(ids.length / 100) }, (_, index) =>
      axios.post(backendUrl + "/api/product/lookup", { ids: ids.slice(index * 100, (index + 1) * 100) },
        { signal: controller.signal }));
    Promise.all(batches).then((responses) => {
      setCartProducts(responses.flatMap(({ data }) => data.products ?? []));
    }).catch((error) => {
      if (!axios.isCancel(error)) toast.error("Could not refresh cart products");
    });
    return () => controller.abort();
  }, [cartIds, catalogStatus]);

  const productsById = new Map([...products, ...cartProducts].map((product) => [product._id, product]));
  const cartLines = Object.entries(cartItems).flatMap(([itemId, sizes]) => {
    const product = productsById.get(itemId);
    return Object.entries(sizes ?? {}).filter(([, quantity]) => quantity > 0)
      .map(([size, quantity]) => {
        const variant = product?.variants?.find((row) => row.sku === size);
        return { itemId, product, size, displaySize: variant?.size ?? size, color: variant?.color, quantity,
          available: Boolean(variant || (!product?.variants?.length && product?.sizes.includes(size))), inStock: (product?.stock?.[size] ?? 0) >= quantity };
      });
  });
  const getCartCount = () => cartLines.reduce((count, line) => count + line.quantity, 0);
  const getCartAmount = () => cartLines.reduce((cents, { available, product, quantity }) =>
    available ? cents + Math.round(product.price * 100) * quantity : cents, 0) / 100;

  const value = {
    savedIds, toggleSaved,
    products, catalogStatus, currency, search, setSearch, showSearch, setShowSearch,
    cartLines, cartReady, addToCart, getCartCount, updateQuantity, getCartAmount,
    navigate, backendUrl, token, setToken, setCartItems, clearGuestCart,
  };

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
};

ShopContextProvider.propTypes = { children: PropTypes.node.isRequired };

export { ShopContext, ShopContextProvider };
