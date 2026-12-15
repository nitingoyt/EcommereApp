export const backendUrl = import.meta.env.DEV ? "" : (import.meta.env.VITE_BACKEND_URL || "").replace(/\/+$/, "");
export const adminUrl = backendUrl + "/admin/";

export const getProductImage = (image) => image ? new URL(image, (backendUrl || window.location.origin) + "/").href : undefined;
