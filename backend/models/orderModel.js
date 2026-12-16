import mongoose from "mongoose"

export const orderStatuses = ["Order Placed", "Packing", "Shipped", "Out for delivery", "Delivered", "Cancelled", "Return requested", "Returned"];

const orderSchema = new mongoose.Schema({
    userId: {type:String, required:true},
    guest: {type:Boolean, default:false},
    returns: {type:Array, default:[]},
    checkoutId: {type:String},
    promotionId: {type:mongoose.Schema.Types.ObjectId},
    promotionCode: {type:String},
    discountCents: {type:Number, default:0},
    stripeSessionId: {type:String},
    stockReserved: {type:Boolean, default:false},
    exchanges: {type:Array, default:[]},
    items: {type:Array, required:true},
    amount: {type:Number, required:true},
    currency: {type:String, enum:["usd", "inr"], default:"usd"},
    address: {type:Object, required:true},
    delivery: {type:Object},
    status: {type:String, required:true, default:"Order Placed"},
    trackingLink: {type:String, default:""},
    trackingNumber: {type:String, default:""},
    paymentMethod: {type:String, required:true},
    payment: {type:Boolean, required:true, default:false},
    date: {type:Number, required:true},
})

orderSchema.index({ userId: 1, checkoutId: 1 }, {
    unique: true,
    partialFilterExpression: { checkoutId: { $type: "string" } },
});
orderSchema.index({ date: -1, _id: -1 });
orderSchema.index({ userId: 1, date: -1 });


const orderModel = mongoose.models.order || mongoose.model('order', orderSchema)

export default orderModel
