import PropTypes from "prop-types";
import { useState } from "react";
import { assets } from "../assets/assets";  
import axios from "axios";                 
import { backendUrl } from "../config";
import { toast } from "react-toastify";        
                                             
const Add = ({ token, product, onSaved }) => {                   
  const [image1, setImage1] = useState(false);
  const [image2, setImage2] = useState(false);
  const [image3, setImage3] = useState(false); 
  const [image4, setImage4] = useState(false); 
                                                           
  const [name, setName] = useState(product?.name ?? "");                     
  const [description, setDescription] = useState(product?.description ?? "");     
  const [price, setPrice] = useState(product?.price ?? "");                  
  const [category, setCategory] = useState(product?.category ?? "Men");           
  const [subCategory, setSubCategory] = useState(product?.subCategory ?? "Topwear");    
  const [bestseller, setBestseller] = useState(product?.bestseller ?? false);           
  const [sizes, setSizes] = useState(product?.sizes ?? []);                           

  const [variants, setVariants] = useState(() => (product?.variants ?? []).map((variant) => ({
    ...variant, stock: product?.stock?.[variant.sku] ?? 0,
  })));
  const updateVariant = (index, name, value) => setVariants((rows) => rows.map((row, position) =>
    position === index ? { ...row, [name]: value } : row));
  const [stock, setStock] = useState(product?.stock ?? {});
  const [material, setMaterial] = useState(product?.material ?? "");
  const [care, setCare] = useState(product?.care ?? "");
  const [fit, setFit] = useState(product?.fit ?? "");
  const [modelHeight, setModelHeight] = useState(product?.modelHeightCm ?? "");
  const [modelSize, setModelSize] = useState(product?.modelSize ?? "");
  const [dimensions, setDimensions] = useState(product?.dimensionsCm ?? {});
  const [measurements, setMeasurements] = useState(product?.measurements ?? {});

  const onSubmitHandler = async (e) => {
    e.preventDefault();
    if (!sizes.length || (!product && ![image1, image2, image3, image4].some(Boolean))) {
      toast.error("Add at least one image and select an available size.");
      return;
    }

    try {
      const formData = new FormData();

      formData.append("name", name);
      formData.append("description", description);
      formData.append("material", material);
      formData.append("care", care);
      formData.append("measurements", JSON.stringify(measurements));
      formData.append("fit", fit);
      formData.append("modelHeightCm", modelHeight);
      formData.append("modelSize", sizes.includes(modelSize) ? modelSize : "");
      formData.append("dimensionsCm", JSON.stringify(Object.fromEntries(sizes.map((size) => [
        size, Object.fromEntries(Object.entries(dimensions[size] ?? {})
          .filter(([, value]) => value !== "").map(([name, value]) => [name, Number(value)])),
      ]))));
      formData.append("price", price);
      formData.append("category", category);
      formData.append("subCategory", subCategory);
      formData.append("bestseller", bestseller);
      formData.append("sizes", JSON.stringify(sizes));
      formData.append("variants", JSON.stringify(variants.map((row) => ({
        ...row, stock: Number(row.stock), imageIndex: Number(row.photo ?? (row.imageIndex + 1)) - 1,
      }))));
      formData.append("stock", JSON.stringify(Object.fromEntries(sizes.map((size) => [size, Number(stock[size] ?? 0)]))));
      if (product) {
        formData.append("id", product._id);
        formData.append("version", product.inventoryVersion ?? 0);
      }

      image1 && formData.append("image1", image1);
      image2 && formData.append("image2", image2);
      image3 && formData.append("image3", image3);
      image4 && formData.append("image4", image4);

    //   console.log(image1)

      const response = await axios.post(
        backendUrl + "/api/product/add",
        formData,
        { headers: { token } }
      );

      if (response.data.success) {
        toast.success(response.data.message);
        if (product) return onSaved?.();
        setStock({});
        setVariants([]);
        setMaterial("");
        setCare("");
        setMeasurements({});
        setFit("");
        setDimensions({});
        setModelSize("");
        setModelHeight("");
        setName("");
        setDescription("");
        setImage1(false);
        setImage2(false);
        setImage3(false);
        setImage4(false);
        setPrice("");
        setSizes([]);
        setBestseller(false);
      } else {
        toast.error(response.data.message);
      }
      //   console.log(response.data);
    } catch (error) {
      
      toast.error(error.response?.data?.message || error.message);
    }
  };

  return (
    <form
      onSubmit={onSubmitHandler}
      className="flex flex-col w-full items-start gap-3"
    >
      <div className="">
        <p className="mb-2">Upload Image</p>
        <div className="flex gap-2">
          <label htmlFor="image1">
            <img
              className="w-20"
              src={!image1 ? assets.upload_area : URL.createObjectURL(image1)}
              alt=""
            />
            <input
              onChange={(e) => setImage1(e.target.files[0])}
              type="file"
              id="image1"
              hidden
            />
          </label>
          <label htmlFor="image2">
            <img
              className="w-20"
              src={!image2 ? assets.upload_area : URL.createObjectURL(image2)}
              alt=""
            />
            <input
              onChange={(e) => setImage2(e.target.files[0])}
              type="file"
              id="image2"
              hidden
            />
          </label>
          <label htmlFor="image3">
            <img
              className="w-20"
              src={!image3 ? assets.upload_area : URL.createObjectURL(image3)}
              alt=""
            />
            <input
              onChange={(e) => setImage3(e.target.files[0])}
              type="file"
              id="image3"
              hidden
            />
          </label>
          <label htmlFor="image4">
            <img
              className="w-20"
              src={!image4 ? assets.upload_area : URL.createObjectURL(image4)}
              alt=""
            />
            <input
              onChange={(e) => setImage4(e.target.files[0])}
              type="file"
              id="image4"
              hidden
            />
          </label>
        </div>
      </div>

      <div className="w-full">
        <p className="mb-2">Product Name</p>
        <input
          onChange={(e) => {
            setName(e.target.value);
          }}
          value={name}
          className="w-full max-w-[500px] px-3 py-2"
          type="text"
          placeholder="Type here"
          required
        />
      </div>
      <div className="w-full">
        <p className="mb-2">Product Description</p>
        <textarea
          onChange={(e) => {
            setDescription(e.target.value);
          }}
          value={description}
          className="w-full max-w-[500px] px-3 py-2"
          type="text"
          placeholder="Write content here"
          required
        />
      </div>
      <div className="flex flex-col sm:flex-row gap-2 w-full sm:gap-8">
        <div className="mb-2">
          <p className="">Product Category</p>
          <select
            value={category}
            aria-label="Department"
            onChange={(e) => {
              setCategory(e.target.value);
            }}
            className="w-full px-3 py-2"
          >
            <option value="Men">Men</option>
            <option value="Women">Women</option>
            <option value="Kids">Kids</option>
          </select>
        </div>
        <div className="mb-2">
          <p className="">Sub Category</p>
          <select
            value={subCategory}
            aria-label="Clothing type"
            onChange={(e) => {
              setSubCategory(e.target.value);
            }}
            className="w-full px-3 py-2"
          >
            <option value="Topwear">Topwear</option>
            <option value="Bottomwear">Bottomwear</option>
            <option value="Winterwear">Winterwear</option>
          </select>
        </div>
        <div className="mb-2">
          <p>Product Price</p>
          <input
            onChange={(e) => {
              setPrice(e.target.value);
            }}
            value={price}
            className="w-full px-3 py-2 sm:w-[120px]"
            type="number"
            min="0"
            step="0.01"
            required
            placeholder="25"
          />
        </div>
      </div>
      <fieldset className="mb-2">
        <legend>Product sizes</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {[...new Set(["XS", "S", "M", "L", "XL", "XXL", ...sizes])].map((size) => (
            <label key={size} className="flex items-center gap-2 rounded border px-3 py-2">
              <input type="checkbox" checked={sizes.includes(size)} onChange={(event) => {
                const checked = event.target.checked;
                setSizes((current) => checked ? [...current, size] : current.filter((item) => item !== size));
              }} />
              {size}
            </label>
          ))}
        </div>
      </fieldset>
      {sizes.length > 0 && variants.length === 0 && <fieldset className="flex flex-wrap gap-4">
        <legend>Stock by size</legend>
        {sizes.map((size) => <label key={size} className="flex flex-col gap-1">
          {size}
          <input className="w-20 p-2" type="number" min="0" step="1" required
            value={stock[size] ?? 0} onChange={(event) => setStock((current) => ({ ...current, [size]: event.target.value }))} />
        </label>)}
      </fieldset>}
      <fieldset className="w-full space-y-3 border p-3">
        <legend className="px-1 font-medium">Color and size SKUs</legend>
        {variants.length > 0 && <p className="text-sm">Customers shop the color and size combinations below.</p>}
        {variants.map((row, index) => (
          <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6" key={index}>
            <label>SKU<input required maxLength={40} value={row.sku} onChange={(event) => updateVariant(index, "sku", event.target.value)} className="block w-full p-1" /></label>
            <label>Color<input required maxLength={50} value={row.color} onChange={(event) => updateVariant(index, "color", event.target.value)} className="block w-full p-1" /></label>
            <label>Size<select required value={row.size} onChange={(event) => updateVariant(index, "size", event.target.value)} className="block w-full p-1">
              <option value="">Select</option>{sizes.map((size) => <option key={size}>{size}</option>)}
            </select></label>
            <label>Stock<input type="number" min="0" step="1" required value={row.stock} onChange={(event) => updateVariant(index, "stock", event.target.value)} className="block w-full p-1" /></label>
            <label>Photo<input type="number" min="1" max="4" required value={row.photo ?? row.imageIndex + 1} onChange={(event) => updateVariant(index, "photo", event.target.value)} className="block w-full p-1" /></label>
            <button type="button" className="underline" onClick={() => setVariants((rows) => rows.filter((_, position) => position !== index))}>Remove SKU</button>
          </div>
        ))}
        <button type="button" className="underline" onClick={() => setVariants((rows) => [...rows, { sku: "", color: "", size: "", stock: 0, imageIndex: 0 }])}>Add color variant</button>
      </fieldset>
      <fieldset className="w-full max-w-lg space-y-3 border p-3">
        <legend className="px-1 font-medium">Fabric, care and garment measurements</legend>
        <label className="block text-sm">
          Fabric composition
          <input className="mt-1 block w-full p-2" value={material} maxLength={160}
            onChange={(event) => setMaterial(event.target.value)} />
        </label>
        <label className="block text-sm">
          Care instructions
          <textarea className="mt-1 block w-full p-2" value={care} maxLength={500}
            onChange={(event) => setCare(event.target.value)} />
        </label>
        <div className="grid gap-3 sm:grid-cols-3">
          <label>Fit<select className="block w-full border p-2" value={fit} onChange={(event) => setFit(event.target.value)}>
            <option value="">Choose fit</option>{["Slim", "Regular", "Relaxed", "Oversized"].map((option) => <option key={option}>{option}</option>)}
          </select></label>
          <label>Model height (cm)<input className="block w-full border p-2" type="number" min="50" max="250" step="0.1"
            value={modelHeight} onChange={(event) => setModelHeight(event.target.value)} /></label>
          <label>Model size<select className="block w-full border p-2" value={sizes.includes(modelSize) ? modelSize : ""}
            onChange={(event) => setModelSize(event.target.value)}>
            <option value="">Choose size</option>{sizes.map((size) => <option key={size}>{size}</option>)}
          </select></label>
        </div>
        {sizes.map((size) => (
          <fieldset key={size} className="grid grid-cols-3 gap-2">
            <legend className="text-sm font-medium">Size {size} garment dimensions (cm)</legend>
            {[["chest", "Chest"], ["waist", "Waist"], ["length", "Length"]].map(([key, label]) => (
              <label key={key} className="text-sm">{label}
                <input className="block w-full border p-2" type="number" min="0.1" max="350" step="0.1"
                  value={dimensions[size]?.[key] ?? ""}
                  onChange={(event) => setDimensions({ ...dimensions, [size]: { ...dimensions[size], [key]: event.target.value } })} />
              </label>
            ))}
          </fieldset>
        ))}
        {sizes.map((size) => (
          <label key={size} className="block text-sm">
            Size {size} measurements
            <input className="mt-1 block w-full p-2" value={measurements[size] ?? ""} maxLength={240}
              placeholder="e.g. Chest 102 cm, length 68 cm" onChange={(event) => setMeasurements((current) => ({
                ...current, [size]: event.target.value,
              }))} />
          </label>
        ))}
      </fieldset>
      <div className="flex gap-2 mt-2">
        <input
          checked={bestseller}
          onChange={(event) => setBestseller(event.target.checked)}
          type="checkbox"
          id="bestseller"
        />
        <label className="cursor-pointer" htmlFor="bestseller">
          Feature on the storefront
        </label>
      </div>

      <button className="w-28 py-3 mt-4 bg-black text-white" type="submit">
        {product ? "SAVE" : "ADD"}
      </button>
    </form>
  );
};

Add.propTypes = { token: PropTypes.string.isRequired,
  product: PropTypes.shape({
    _id: PropTypes.string, inventoryVersion: PropTypes.number, name: PropTypes.string, description: PropTypes.string,
    price: PropTypes.number, category: PropTypes.string, subCategory: PropTypes.string, bestseller: PropTypes.bool,
    sizes: PropTypes.arrayOf(PropTypes.string), stock: PropTypes.objectOf(PropTypes.number),
    variants: PropTypes.arrayOf(PropTypes.object),
    fit: PropTypes.string, modelHeightCm: PropTypes.number, modelSize: PropTypes.string, dimensionsCm: PropTypes.objectOf(PropTypes.object),
    material: PropTypes.string, care: PropTypes.string, measurements: PropTypes.objectOf(PropTypes.string),
  }),
  onSaved: PropTypes.func,
};

export default Add;
