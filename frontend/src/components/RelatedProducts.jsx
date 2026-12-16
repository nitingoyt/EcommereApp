import PropTypes from "prop-types";
import { useContext, useEffect, useState } from "react";
import { ShopContext } from "../context/ShopContext";
import axios from "axios";
import { backendUrl } from "../config";
import Title from "../components/Title";
import ProductItem from "../components/ProductItem";

const RelatedProducts = ({ currentId, category, subCategory }) => {
  const { catalogStatus } = useContext(ShopContext);
  const [related, setRelated] = useState([]);
  useEffect(() => {
    if (!["ready", "demo"].includes(catalogStatus)) return;
    const controller = new AbortController();
    axios.get(backendUrl + "/api/product/list", {
      params: { page: 1, limit: 6, category, subCategory }, signal: controller.signal,
    }).then(({ data }) => {
      setRelated((data.products ?? []).filter((item) => item._id !== currentId).slice(0, 5));
    }).catch(() => {});
    return () => controller.abort();
  }, [currentId, category, subCategory, catalogStatus]);

  if (!related.length) return null;
  return (
    <div className="my-24">
      <div className="text-center text-3xl py-2">
        <Title text1={"RELATED"} text2={"PRODUCTS"} />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 gap-y-6 ">
        {related.map((item) => (
          <ProductItem
            key={item._id}
            id={item._id}
            name={item.name}
            price={item.price}
            image={item.image}
            variants={item.variants}
          />
        ))}
      </div>
    </div>
  );
};

RelatedProducts.propTypes = {
  currentId: PropTypes.string.isRequired,
  category: PropTypes.string.isRequired,
  subCategory: PropTypes.string.isRequired,
};

export default RelatedProducts;
