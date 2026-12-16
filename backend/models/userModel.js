import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
    name: { type: String, required: true },
    email: { type: String, unique: true, required: true },
    password: { type: String, required: true },
    resetHash: { type: String, select: false, index: { sparse: true } },
    resetExpires: { type: Date, select: false },
    sessionVersion: { type: Number, default: 0 },
    mergedGuestCarts: { type: [String], default: undefined, select: false },
    addresses: { type: Array, default: undefined, select: false },
    cartData: { type: Object, default: {} }
},{minimize:false});


const userModel = mongoose.models.user || mongoose.model('user', userSchema);

export default userModel;
