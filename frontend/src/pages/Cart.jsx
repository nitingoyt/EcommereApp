import { useContext } from "react";
import { ShopContext } from "../context/ShopContext";
import Title from "../components/Title";
import { assets } from "../assets/assets";
import CartTotal from "../components/CartTotal";
import { getProductImage } from "../config";

const Cart = () => {
  const { cartLines, cartReady, catalogStatus, currency, updateQuantity, navigate } = useContext(ShopContext);
  const canCheckout = cartReady && catalogStatus === "ready" && cartLines.length > 0 && cartLines.every((line) => line.available && line.inStock);

  return (
    <div className="border-t pt-14">
      <div className="text-2xl mb-3">
        <Title text1="YOUR" text2="CART" />
      </div>
      {cartReady && cartLines.length === 0 && <p>Your cart is empty.</p>}
      {cartLines.map(({ itemId, product, size, displaySize, color, quantity, available, inStock }) => (
        <div
          key={JSON.stringify([itemId, size])}
          className="py-4 border-t border-b text-gray-700 grid grid-cols-[4fr_0.5fr_0.5fr] sm:grid-cols-[4fr_2fr_0.5fr] items-center gap-4"
        >
          <div className="flex items-start gap-6">
            {product?.image?.[0] && <img className="w-16 sm:w-20" src={getProductImage(product.image[0])} alt="" />}
            <div>
              <p className="text-xs sm:text-lg font-medium">{product?.name ?? "Unavailable product"}</p>
              <div className="flex items-center gap-5 mt-2">
                {available ? <p>{currency}{product.price.toFixed(2)}</p> : <p>Remove this item to continue.</p>}
                <p className="px-2 sm:px-3 sm:py-1 border bg-slate-50">{[color, displaySize].filter(Boolean).join(" · ")}</p>
                {available && !inStock && <p className="text-red-700">Only {product.stock?.[size] ?? 0} in stock.</p>}
              </div>
            </div>
          </div>
          {available ? (
            <input
              aria-label={`Quantity for ${product.name}, size ${displaySize}`}
              onBlur={async (event) => {
                const input = event.target;
                const next = Number(event.target.value);
                if (!Number.isSafeInteger(next) || next <= 0 || next > (product.stock?.[size] ?? 0)) {
                  input.value = quantity;
                } else if (next !== quantity && await updateQuantity(itemId, size, next) === false) {
                  input.value = quantity;
                }
              }}
              className="border max-w-14 sm:max-w-20 px-1 sm:px-2 py-1"
              type="number"
              min={1}
              max={product.stock?.[size]}
              key={quantity}
              defaultValue={quantity}
            />
          ) : <span>{quantity}</span>}
          <button type="button" onClick={() => updateQuantity(itemId, size, 0)} aria-label="Remove item">
            <img className="w-4 sm:w-5" src={assets.bin_icon} alt="" />
          </button>
        </div>
      ))}
      <div className="flex justify-end my-20">
        <div className="w-full sm:w-[450px]">
          <CartTotal />
          <div className="w-full text-end">
            <button
              disabled={!canCheckout}
              onClick={() => navigate("/place-order")}
              className="bg-black text-white text-sm my-8 px-8 py-3 disabled:opacity-50"
            >
              PROCEED TO CHECKOUT
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Cart;
