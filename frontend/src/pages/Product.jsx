import { useContext, useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { ShopContext } from "../context/ShopContext";
import { Link } from "react-router-dom";
import SaveProductButton from "../components/SaveProductButton";
import { trackShopEvent } from "../shopAnalytics";
import DeliveryCheck from "../components/DeliveryCheck";
import FitReviews from "../components/FitReviews";
import { toast } from "react-toastify";
import RelatedProducts from "../components/RelatedProducts";
import PropTypes from "prop-types";
import axios from "axios";
import { backendUrl, getProductImage } from "../config";

const Product = () => {
  const { productId } = useParams();
  const { products, catalogStatus } = useContext(ShopContext);
  const seed = products.find((item) => item._id === productId);
  const [remote, setRemote] = useState(null);
  useEffect(() => {
    if (!["ready", "demo"].includes(catalogStatus)) return;
    const controller = new AbortController();
    axios.post(backendUrl + "/api/product/lookup", { ids: [productId] }, { signal: controller.signal })
      .then(({ data }) => setRemote({ id: productId, product: data.products[0] }))
      .catch((error) => {
        if (!axios.isCancel(error)) setRemote({ id: productId });
      });
    return () => controller.abort();
  }, [productId, catalogStatus]);
  const product = remote?.id === productId ? remote.product : seed;
  if (!product && (catalogStatus === "loading" || (["ready", "demo"].includes(catalogStatus) && remote?.id !== productId))) {
    return <p className="py-8">Loading product…</p>;
  }
  if (!product) return <p className="py-8">Product unavailable.</p>;
  return <ProductDetails key={productId} product={product} />;
};

const ProductDetails = ({ product: productData }) => {
  const { currency, addToCart, token } = useContext(ShopContext);
  const variants = productData.variants ?? [];
  const colors = [...new Set(variants.map((row) => row.color))];
  const [search] = useSearchParams();
  const [selectedColor, setColor] = useState(search.get("color") ?? "");
  const color = colors.includes(selectedColor) ? selectedColor : colors[0];
  const [selectedImage, setImage] = useState(null);
  const image = selectedImage ?? productData.image[variants.find((row) => row.color === color)?.imageIndex ?? 0];
  const [size, setSize] = useState("");
  const options = color ? variants.filter((row) => row.color === color) : productData.sizes.map((item) => ({ size: item, sku: item }));
  const option = options.find((row) => row.size === size)?.sku;
  const [added, setAdded] = useState(false);
  const [alerts, setAlerts] = useState([]);

  async function notifyWhenRestocked() {
    try {
      await axios.post(backendUrl + "/api/product/stock-alert", { productId: productData._id, option }, { headers: { token } });
      setAlerts((current) => [...current, option]);
      toast.success("We’ll email your account when this option is back.");
    } catch (error) {
      toast.error(error.response?.data?.message ?? "Could not subscribe.");
    }
  }
  const id = productData._id;
  useEffect(() => { trackShopEvent("product_view", id); }, [id]);
  const measuredSizes = productData.sizes.filter((item) => productData.dimensionsCm?.[item] || productData.measurements?.[item]);

  return (
    <div className="border-t-2 pt-10 transition-opacity ease-in duration-500 opacity-100">
      {/* --------------Product data------------ */}
      <div className="flex gap-12 sm:gap-12 flex-col sm:flex-row  ">
        {/*-------------- Product Images---------- */}
        <div className="flex-1 flex flex-col-reverse gap-3 sm:flex-row">
          <div className="flex sm:flex-col overflow-x-auto sm:overflow-y-scroll justify-between sm:justify-normal sm:w-[18.7%] w-full">
            {productData.image.map((item, index) => (
              <button type="button"
                onClick={() => setImage(item)}
                key={item}
                aria-label={"Show product photo " + (index + 1)}
                aria-pressed={image === item}
                className="w-[24%] sm:w-full sm:mb-3 flex-shrink-0"
              >
                <img className="w-full" src={getProductImage(item)} alt="" />
              </button>
            ))}
          </div>
          <div className="w-full sm:w-[80%] ">
            {image && <img src={getProductImage(image)} className="w-full h-auto" alt={productData.name} />}
          </div>
        </div>
        {/* ------------Product Info------------- */}
        <div className="flex-1">
          <h1 className="font-medium text-2xl mt-2">{productData.name}</h1>
          <p className="mt-5 text-3xl font-medium">{currency}{productData.price.toFixed(2)}</p>
          <p className="mt-5 text-gray-500 md:w-4/5 ">{productData.description}</p>
          <div className="flex flex-col gap-4 my-8">
            {colors.length > 0 && <label>Color
              <select className="ml-3 border px-3 py-2" value={color} onChange={(event) => {
                const next = event.target.value;
                setColor(next);
                setSize("");
                setAdded(false);
                const row = variants.find((item) => item.color === next);
                setImage(productData.image[row?.imageIndex ?? 0]);
              }}>
                {colors.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>}
            <p>Select size</p>
            <div className="flex gap-2">
              {
                options.map(({ size: item, sku, imageIndex })=>(
                  <button aria-label={item + (!productData.stock?.[sku] ? " (out of stock)" : "")} aria-pressed={item === size} onClick={() => { setSize(item); setAdded(false); if (imageIndex !== undefined) setImage(productData.image[imageIndex]); }} className={`border py-2 px-4 bg-gray-100 ${!productData.stock?.[sku] ? "text-stone-500" : ""} ${item === size ? 'border-pink-500' : ''} `} key={sku}>{item}</button>
                ))
              }
            </div>
          </div>
          <button disabled={!productData.stock?.[option]} onClick={async () => {
            if (await addToCart(productData._id, option, productData.stock?.[option] ?? 0)) setAdded(true);
          }} className="bg-black px-8 py-3 text-sm text-white hover:bg-stone-700 disabled:opacity-50">
            Add to cart
          </button>
          <span className="ml-2 inline-block"><SaveProductButton id={productData._id} name={productData.name} /></span>
          {option && !productData.stock?.[option] && <div className="mt-3 text-sm">
            {token ? <button type="button" onClick={notifyWhenRestocked} disabled={alerts.includes(option)} className="underline">
              {alerts.includes(option) ? "Restock alert saved" : "Notify me when back in stock"}
            </button> : <Link className="underline" to="/login" state={{ next: "/product/" + productData._id }}>Sign in for a restock alert</Link>}
          </div>}
          {!(variants.length ? variants : productData.sizes.map((sku) => ({ sku }))).some(({ sku }) => productData.stock?.[sku] > 0) &&
            <p className="mt-3 text-sm">This style is currently out of stock.</p>}
          {added && <span role="status"><Link to="/cart" className="ml-4 text-sm underline">View cart</Link></span>}
          <DeliveryCheck />
          <details className="mt-8 border-y py-3 text-sm">
            <summary className="cursor-pointer font-medium">Size guide</summary>
            {productData.fit && <p className="mt-3">Fit · {productData.fit}</p>}
            {(productData.modelHeightCm || productData.modelSize) && <p className="mt-3">
              {productData.modelHeightCm && "Model height " + productData.modelHeightCm + " cm"}
              {productData.modelHeightCm && productData.modelSize && " · "}
              {productData.modelSize && "Wearing size " + productData.modelSize}
            </p>}
            {measuredSizes.length ? (
              <>
                <p className="mt-3">Compare these garment measurements with a piece you already own.</p>
                <table className="mt-3 w-full text-left">
                  <thead><tr>{["Size", "Chest (cm)", "Waist (cm)", "Length (cm)"].map((label) =>
                    <th key={label} scope="col" className="pb-2 pr-2">{label}</th>)}</tr></thead>
                  <tbody>{measuredSizes.map((item) => <tr className="border-t" key={item}>
                    <th scope="row" className="py-2 pr-3">{item}</th>
                    {productData.dimensionsCm?.[item] ? ["chest", "waist", "length"].map((field) => (
                      <td key={field}>{productData.dimensionsCm[item][field] ?? "—"}</td>
                    )) : <td colSpan={3}>{productData.measurements?.[item]}</td>}
                  </tr>)}</tbody>
                </table>
              </>
            ) : <p className="mt-3">Garment measurements are unavailable for this style. See the size options or contact NEVER for fit help.</p>}
          </details>
          {(productData.material || productData.care) && <details className="border-b py-3 text-sm">
            <summary className="cursor-pointer font-medium">Fabric and care</summary>
            {productData.material && <p className="mt-3">{productData.material}</p>}
            {productData.care && <p className="mt-3 whitespace-pre-line">{productData.care}</p>}
          </details>}
        </div>
      </div>
      <FitReviews id={productData._id} />
      <RelatedProducts currentId={productData._id} category={productData.category} subCategory={productData.subCategory} />
    </div>
  );
};

ProductDetails.propTypes = {
  product: PropTypes.shape({
    _id: PropTypes.string.isRequired,
    name: PropTypes.string.isRequired,
    description: PropTypes.string.isRequired,
    price: PropTypes.number.isRequired,
    image: PropTypes.arrayOf(PropTypes.string).isRequired,
    stock: PropTypes.objectOf(PropTypes.number),
    sizes: PropTypes.arrayOf(PropTypes.string).isRequired,
    variants: PropTypes.arrayOf(PropTypes.object),
    material: PropTypes.string,
    care: PropTypes.string,
    measurements: PropTypes.objectOf(PropTypes.string),
    dimensionsCm: PropTypes.objectOf(PropTypes.object),
    fit: PropTypes.string,
    modelHeightCm: PropTypes.number,
    modelSize: PropTypes.string,
    category: PropTypes.string.isRequired,
    subCategory: PropTypes.string.isRequired,
  }).isRequired,
};

export default Product;
