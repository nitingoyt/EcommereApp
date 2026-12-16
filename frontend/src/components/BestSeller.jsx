import { useContext, useEffect, useState } from "react";
import axios from "axios";
import { backendUrl } from "../config";
import { ShopContext } from "../context/ShopContext";
import Title from "./Title";
import ProductItem from "./ProductItem";

const BestSeller = () => {
  const { catalogStatus } = useContext(ShopContext);
  const [bestSeller, setBestSeller] = useState([]);

  useEffect(() => {
    if (!["ready", "demo"].includes(catalogStatus)) return;
    const controller = new AbortController();
    axios.get(backendUrl + "/api/product/list", {
      params: { page: 1, limit: 5, featured: true }, signal: controller.signal,
    }).then(({ data }) => setBestSeller(data.products ?? [])).catch(() => {});
    return () => controller.abort();
  }, [catalogStatus]);

  if (!bestSeller.length) return null;
  return (
    <div className="my-10">
      <div className="text-center text-3xl py-8">
        <Title text1="FEATURED" text2="STYLES" />
        <p className="w-3/4 m-auto text-xs sm:text-sm md:text-base text-gray-600">
          {" "}
          A selection from the NEVER collection.
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 gap-y-6">
        {bestSeller.map((item) => (
          <ProductItem
            key={item._id}
            id={item._id}
            image={item.image}
            variants={item.variants}
            name={item.name}
            price={item.price}
          />
        ))}
      </div>
    </div>
  );
};

export default BestSeller;
