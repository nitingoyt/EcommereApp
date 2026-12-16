import StorePolicy from "./pages/StorePolicy";
import PasswordReset from "./pages/PasswordReset";
import Wishlist from "./pages/Wishlist";
import Home from "./pages/Home";
import Contact from "./pages/Contact";
import Collection from "./pages/Collection";
import About from "./pages/About";
import Product from "./pages/Product";
import Cart from "./pages/Cart";
import Login from "./pages/Login";
import PlaceOrder from "./pages/PlaceOrder";
import GuestOrder from "./pages/GuestOrder";
import Orders from "./pages/Orders";
import Navbar from "./components/Navbar";
import { Route, Routes } from "react-router-dom";
import Footer from "./components/Footer";
import SearchBar from "./components/SearchBar";
import { ToastContainer } from "react-toastify";
import { useContext } from "react";
import { ShopContext } from "./context/ShopContext";

const App = () => {
  const { catalogStatus } = useContext(ShopContext);
  return (
    <div className="px-4 sm:px-[5vw] md:px-[7vw] lg:px-[9vw]">
      <ToastContainer />
      <Navbar />
      {catalogStatus === "demo" && <p role="status" className="mb-4 bg-stone-100 px-4 py-2 text-sm text-stone-700">Demo catalog. Checkout is paused while the database reconnects.</p>}
      {catalogStatus === "error" && <p role="status" className="mb-4 bg-stone-100 px-4 py-2 text-sm text-stone-700">The store server is unavailable. Reconnecting…</p>}
      <SearchBar />
      <Routes>
        <Route path="/" element={<Home />}></Route>
        <Route path="/collection" element={<Collection />}></Route>
        <Route path="/contact" element={<Contact />}></Route>
        <Route path="/about" element={<About />}></Route>
        <Route path="/product/:productId" element={<Product />}></Route>
        <Route path="/wishlist" element={<Wishlist />} />
        <Route path="/cart" element={<Cart />}></Route>
        <Route path="/login" element={<Login />}></Route>
        <Route path="/place-order" element={<PlaceOrder />}></Route>
        <Route path="/guest-order" element={<GuestOrder />} />
        <Route path="/orders" element={<Orders />}></Route>
        <Route path="/reset-password" element={<PasswordReset />} />
        <Route path="/info/:section" element={<StorePolicy />} />
        <Route path="*" element={<p className="py-10">This page could not be found.</p>} />
      </Routes>
      <Footer />
    </div>
  );
};

export default App;
