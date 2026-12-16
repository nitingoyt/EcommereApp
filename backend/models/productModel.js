import mongoose from "mongoose";

const variantSchema = new mongoose.Schema({
    sku: { type: String, required: true },
    color: { type: String, required: true },
    size: { type: String, required: true },
    imageIndex: { type: Number, default: 0 },
}, { _id: false });

const productSchema = new mongoose.Schema({
    name: { type: String, required: true },
    description: { type: String, required: true },
    price: { type: Number, required: true },
    image: { type: Array, required: true },
    category: { type: String, required: true },
    subCategory: { type: String, required: true },
    sizes: { type: Array, required: true },
    inventoryVersion: { type: Number, default: 0 },
    variants: { type: [variantSchema], default: undefined },
    stock: { type: Map, of: Number },
    material: { type: String, maxlength: 160 },
    care: { type: String, maxlength: 500 },
    measurements: { type: Map, of: String },
    dimensionsCm: { type: Map, of: new mongoose.Schema({
        chest: Number, waist: Number, length: Number,
    }, { _id: false }) },
    fit: { type: String, enum: ["", "Slim", "Regular", "Relaxed", "Oversized"] },
    modelHeightCm: Number,
    modelSize: String,
    bestseller: { type: Boolean},
    date: { type: Number, required: true }
});

productSchema.index({ "variants.sku": 1 }, { unique: true, sparse: true });
productSchema.index({ date: -1, _id: 1 });
productSchema.index({ price: 1, _id: 1 });

const productModel = mongoose.models.product || mongoose.model('product', productSchema)


export default productModel;
