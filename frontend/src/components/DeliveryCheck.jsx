import { useState } from "react";
import axios from "axios";
import { deliveryDateLabel } from "../delivery";
import { backendUrl } from "../config";

function formatDeliveryFee({ feeCents, currency }) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency }).format(feeCents / 100);
}

export default function DeliveryCheck() {
  const [pin, setPin] = useState("");
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  async function checkDelivery(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const { data } = await axios.get(backendUrl + "/api/delivery/quote", {
        params: { country: "India", postalCode: pin.trim() }, timeout: 8000,
      });
      setResult(data);
    } catch (error) {
      setResult({ message: error.response?.data?.message ?? "Could not check delivery. Try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-6 border-t pt-4 text-sm">
      <form className="flex flex-wrap items-end gap-2" onSubmit={checkDelivery}>
        <label className="block">
          Check delivery by PIN code
          <input name="delivery-pin" className="mt-1 block w-40 border p-2" inputMode="numeric"
            pattern="[1-9][0-9]{5}" title="Enter a six-digit Indian PIN code" placeholder="e.g. 110001"
            autoComplete="postal-code" maxLength={6} required disabled={busy} value={pin}
            onChange={(event) => { setPin(event.target.value); setResult(null); }} />
        </label>
        <button className="border px-4 py-2" disabled={busy}>{busy ? "Checking…" : "Check"}</button>
      </form>
      {result && <p className="mt-2" role="status">{result.message ?? (
        <>Delivery {formatDeliveryFee(result)} · Estimated {deliveryDateLabel(result)}</>
      )}</p>}
    </div>
  );
}
