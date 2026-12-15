import { useContext } from 'react';
import { ShopContext } from '../context/ShopContext';
import { Link } from 'react-router-dom';
import PropTypes from 'prop-types';
import SaveProductButton from './SaveProductButton';
import { getProductImage } from '../config';

const ProductItem = ({ id, image, name, price }) => {
  const { currency } = useContext(ShopContext);

  return (
    <article className="relative">
    <Link className="block text-gray-700" to={`/product/${id}`}>
      <div className="aspect-[3/4] overflow-hidden bg-stone-100">
        {image?.[0] && <img
          className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
          src={getProductImage(image?.[0])}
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
    <SaveProductButton id={id} name={name} compact />
    </article>
  );
};

ProductItem.propTypes = {
  id: PropTypes.string.isRequired,
  image: PropTypes.arrayOf(PropTypes.string),
  name: PropTypes.string.isRequired,
  price: PropTypes.number.isRequired,
};

export default ProductItem;
