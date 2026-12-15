export const backendUrl = window.location.origin;
const { hostname, port } = window.location;
const localApi = ["localhost", "127.0.0.1"].includes(hostname) && port === "4000";
export const storefrontUrl = import.meta.env.VITE_STOREFRONT_URL || (localApi ? "http://" + hostname + ":5173/" : "/");

export const getProductImage = (image) => image ? new URL(image, backendUrl + "/").href : undefined;

export const currency = import.meta.env.VITE_STORE_CURRENCY === "inr" ? "₹" : "$";
