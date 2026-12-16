import { storefrontCurrency } from "./onlinePayments.js";

const indiaPin = /^[1-9][0-9]{5}$/;
const standardFee = 3500;
const indiaCalendar = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata", year: "numeric", month: "numeric", day: "numeric",
});

function businessDate(from, days) {
  const date = new Date(from);
  let remaining = days;
  while (remaining > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (date.getUTCDay() !== 0 && date.getUTCDay() !== 6) remaining--;
  }
  return date.toISOString().slice(0, 10);
}

function indiaDeliveryDates(minDays, maxDays) {
  const parts = Object.fromEntries(indiaCalendar.formatToParts(new Date()).map(({ type, value }) => [type, value]));
  const today = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day));
  return { estimatedFrom: businessDate(today, minDays), estimatedTo: businessDate(today, maxDays) };
}

function readZones() {
  const zones = JSON.parse(process.env.INDIA_DELIVERY_ZONES || "{}");
  if (!zones || Array.isArray(zones) || typeof zones !== "object") {
    throw new Error("INDIA_DELIVERY_ZONES must be a JSON object of PIN prefixes.");
  }
  for (const [prefix, zone] of Object.entries(zones)) {
    if (!/^[1-9][0-9]{0,5}$/.test(prefix) || !zone || !Number.isSafeInteger(zone.feeCents) || zone.feeCents < 0 ||
        !Number.isInteger(zone.minDays) || !Number.isInteger(zone.maxDays) ||
        zone.minDays < 1 || zone.maxDays < zone.minDays || zone.maxDays > 60) {
      throw new Error("Check the PIN prefixes, shipping fees and delivery windows in INDIA_DELIVERY_ZONES.");
    }
  }
  return zones;
}

export function deliveryQuote(country, postalCode) {
  const destination = typeof country === "string" ? country.trim().toLowerCase() : "";
  const pin = typeof postalCode === "string" ? postalCode.trim() : "";
  const india = destination === "india" || destination === "in";
  if (!destination) return { message: "Choose a delivery country." };
  if (india && !indiaPin.test(pin)) return { message: "Enter a valid six-digit Indian PIN code." };

  const rates = process.env.SHIPPING_RATES ? Object.entries(JSON.parse(process.env.SHIPPING_RATES)) : null;
  const fee = rates
    ? rates.find(([name]) => india ? ["india", "in"].includes(name.trim().toLowerCase()) : name.trim().toLowerCase() === destination)?.[1]
    : standardFee;
  const zones = india ? readZones() : {};
  const prefixes = Object.keys(zones).sort((a, b) => b.length - a.length);
  const zone = zones[prefixes.find((prefix) => pin.startsWith(prefix))];
  const feeCents = zone?.feeCents ?? fee;
  if ((prefixes.length && !zone) || !Number.isSafeInteger(feeCents) || feeCents < 0) {
    return { message: india ? "Delivery is unavailable for this PIN code." : "Delivery is unavailable for this country." };
  }
  if (!india) return { feeCents, currency: storefrontCurrency() };
  const minDays = zone?.minDays ?? 4;
  const maxDays = zone?.maxDays ?? 8;
  return { feeCents, currency: storefrontCurrency(), minDays, maxDays, ...indiaDeliveryDates(minDays, maxDays) };
}
