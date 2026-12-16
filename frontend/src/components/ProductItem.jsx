import { useContext, useState } from 'react';
import { ShopContext } from '../context/ShopContext';
import { Link } from 'react-router-dom';
import PropTypes from 'prop-types';
import SaveProductButton from './SaveProductButton';
import { getProductImage } from '../config';

const swatchColors = {
  black: "#202020", white: "#fff", navy: "#26354f", cream: "#f4ead2", grey: "#8d8d8d",
  gray: "#8d8d8d", olive: "#686b3f", beige: "#d9c7a8", brown: "#704833",
  burgundy: "#74334b", red: "#bd4949", blue: "#506b9d", green: "#537251", pink: "#da9fae",
};

const ProductItem = ({ id, image, name, price, variants = [] }) => {
  const { currency } = useContext(ShopContext);
  const [selectedColor, setSelectedColor] = useState("");
  const colors = [...new Set(variants.map((variant) => variant.color).filter(Boolean))];
  const selectedVariant = variants.find((variant) => variant.color === selectedColor);
  const picture = image?.[selectedVariant?.imageIndex ?? 0] ?? image?.[0];
  const productUrl = "/product/" + id + (selectedColor ? "?color=" + encodeURIComponent(selectedColor) : "");

  return (
    <article className="relative">
    <Link className="block text-gray-700" to={productUrl}>
      <div className="aspect-[3/4] overflow-hidden bg-stone-100">
        {picture && <img
          className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
          src={getProductImage(picture)}
          alt={name}
          loading="lazy"
        />}
      </div>
      <p className="pt-3 pb-1 text-sm">{name}</p>
      <p className="text-sm font-medium">
        {currency}
        {price.toFixed(2)}
      </p>
    </Link>
    {colors.length > 0 && <div className="mt-2 flex flex-wrap gap-2" aria-label="Preview colors">
      {colors.map((color) => {
        const background = swatchColors[color.toLowerCase()];
        return <button key={color} type="button" onClick={() => setSelectedColor(color)} title={color}
          aria-label={color} aria-pressed={selectedColor === color}
          className={"rounded-full border px-2 py-1 text-xs " + (selectedColor === color ? "border-black" : "border-stone-300")}>
          {background ? <span aria-hidden="true" className="block h-3 w-3 rounded-full border" style={{ backgroundColor: background }} /> : color}
        </button>;
      })}
    </div>}
    <SaveProductButton id={id} name={name} compact />
    </article>
  );
};

ProductItem.propTypes = {
  id: PropTypes.string.isRequired,
  image: PropTypes.arrayOf(PropTypes.string),
  name: PropTypes.string.isRequired,
  price: PropTypes.number.isRequired,
  variants: PropTypes.arrayOf(PropTypes.shape({ color: PropTypes.string, imageIndex: PropTypes.number })),
};

export default ProductItem;
