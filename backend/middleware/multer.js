import multer from "multer";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const uploadDirectory = process.env.UPLOAD_DIRECTORY || fileURLToPath(new URL("../uploads/", import.meta.url));
mkdirSync(uploadDirectory, { recursive: true });

const allowedImages = new Map([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
  ["image/gif", ".gif"],
  ["image/avif", ".avif"],
]);

const storage = multer.diskStorage({
  destination: uploadDirectory,
  filename: (req, file, callback) => callback(null, randomUUID() + allowedImages.get(file.mimetype)),
});

export default multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024, files: 4 },
  fileFilter: (req, file, callback) => {
    if (allowedImages.has(file.mimetype)) return callback(null, true);
    callback(Object.assign(new Error("Choose a JPG, PNG, WebP, GIF, or AVIF image."), { status: 400 }));
  },
});
