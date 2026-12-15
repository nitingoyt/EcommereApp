import mongoose from "mongoose";
import { setServers } from "node:dns/promises";

export default async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("Set MONGODB_URI in backend/.env");
  }

  try {
    const dnsServers = process.env.MONGODB_DNS_SERVERS;
    if (dnsServers && uri.startsWith("mongodb+srv://")) {
      setServers(dnsServers.split(",").map((server) => server.trim()));
    }
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
    console.log("MongoDB connected");
  } catch (error) {
    const reason = error.code ? `${error.name}, ${error.code}` : error.name;
    throw new Error(`MongoDB connection failed (${reason}). Check MONGODB_URI and Atlas network access.`, { cause: error });
  }
}
