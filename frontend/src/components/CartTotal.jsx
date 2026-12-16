import { useContext } from "react";
import PropTypes from "prop-types";
import { ShopContext } from "../context/ShopContext";
import Title from "./Title";

export default function CartTotal({ delivery, confirmedTotal, discount = 0 }) {
  const { currency, getCartAmount, cartLines } = useContext(ShopContext);
  const subtotal = getCartAmount();
  const shipping = Number.isSafeInteger(delivery?.feeCents) ? delivery.feeCents / 100 : null;
  const total = confirmedTotal === undefined ? subtotal + (shipping ?? 0) : confirmedTotal / 100;
  const format = (amount) => currency + amount.toFixed(2);

  return (
    <div className="w-full">
      <div className="text-2xl"><Title text1="CART" text2="TOTALS" /></div>
      <dl className="mt-2 divide-y text-sm">
        <div className="flex justify-between py-2"><dt>Subtotal</dt><dd>{format(subtotal)}</dd></div>
        <div className="flex justify-between py-2">
          <dt>Shipping</dt><dd>{shipping !== null ? format(shipping) : "Calculated at checkout"}</dd>
        </div>
        {discount > 0 && <div className="flex justify-between py-2"><dt>Offer savings</dt><dd>−{format(discount / 100)}</dd></div>}
        {(shipping !== null || cartLines.length === 0) && (
          <div className="flex justify-between py-2 font-semibold"><dt>Total</dt><dd>{format(total)}</dd></div>
        )}
      </dl>
    </div>
  );
}

CartTotal.propTypes = {
  delivery: PropTypes.shape({ feeCents: PropTypes.number }),
  confirmedTotal: PropTypes.number,
  discount: PropTypes.number,
};
