import { useEffect, useState } from "react";
import axios from "axios";
import { backendUrl } from "../config";
import { toast } from "react-toastify";

const initialOffer = {
  code: "", label: "", kind: "percent", value: "", minimum: "0", minimumItems: "1",
  subCategory: "", expiry: "", limit: "0",
};

export default function StoreOperations() {
  const [report, setReport] = useState(null);
  const [offers, setOffers] = useState([]);
  const [offer, setOffer] = useState(initialOffer);
  const [csv, setCsv] = useState("");
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const base = backendUrl + "/api/store";

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      axios.get(base + "/reports", { signal: controller.signal }),
      axios.get(base + "/promotions", { signal: controller.signal }),
    ]).then(([stats, promos]) => {
      setReport(stats.data);
      setOffers(promos.data.promotions);
    }).catch((error) => {
      if (!axios.isCancel(error)) toast.error(error.response?.data?.message ?? "Could not load store operations.");
    });
    return () => controller.abort();
  }, [base]);

  async function createOffer(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const { data } = await axios.post(base + "/promotions", {
        ...offer, expires: new Date(offer.expiry).toISOString(), minimumItems: Number(offer.minimumItems),
        minimumCents: Math.round(Number(offer.minimum) * 100), limit: Number(offer.limit),
        value: offer.kind === "fixed" ? Math.round(Number(offer.value) * 100) : Number(offer.value),
      });
      setOffers((current) => [data.promotion, ...current]);
      setOffer(initialOffer);
      toast.success("Offer created.");
    } catch (error) {
      toast.error(error.response?.data?.message ?? "Could not create the offer.");
    } finally {
      setBusy(false);
    }
  }

  async function disable(id) {
    try {
      await axios.post(base + "/promotions/disable", { id });
      setOffers((current) => current.map((item) => item._id === id ? { ...item, active: false } : item));
    } catch (error) {
      toast.error(error.response?.data?.message ?? "Could not disable the offer.");
    }
  }

  async function validateCsv(apply) {
    setBusy(true);
    try {
      const { data } = await axios.post(base + "/catalog.csv", { csv, apply });
      setPreview(data);
      if (data.applied) toast.success("Catalog updates saved.");
    } catch (error) {
      setPreview(null);
      toast.error(error.response?.data?.message ?? "Could not read the CSV.");
    } finally {
      setBusy(false);
    }
  }

  const field = (key) => ({
    value: offer[key], onChange: (event) => setOffer({ ...offer, [key]: event.target.value }),
    className: "mt-1 block w-full rounded border p-2",
  });
  const totals = report?.totals;
  const currency = report?.currency === "inr" ? "₹" : "$";

  return (
    <div className="space-y-10">
      <section>
        <h1 className="text-2xl font-semibold">Store operations</h1>
        <h2 className="mt-5 text-lg font-medium">Last 30 days</h2>
        <dl className="grid gap-3 grid-cols-2 lg:grid-cols-4">
          {[
            ["Orders", totals?.orders ?? 0],
            ["Order value", currency + (totals?.sales ?? 0).toFixed(2)],
            ["Recorded collections", currency + (totals?.collected ?? 0).toFixed(2)],
            ["Returns requested or completed", totals?.returns ?? 0],
          ].map(([label, value]) => (
            <div className="border bg-white p-3" key={label}><dt>{label}</dt><dd className="text-xl font-medium">{value}</dd></div>
          ))}
        </dl>
        {report?.activity && <>
          <h3 className="mt-5 font-medium">Storefront activity</h3>
          <dl className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[["Product views", report.activity.counts.product_view], ["Adds to cart", report.activity.counts.add_to_cart],
              ["Checkout starts", report.activity.counts.checkout_start], ["Orders placed", totals?.orders]].map(([label, value]) => (
              <div className="border bg-white p-3" key={label}><dt>{label}</dt><dd className="text-lg">{value ?? 0}</dd></div>
            ))}
          </dl>
          {report.activity.products.length > 0 && <>
            <h4 className="mt-3 font-medium">Most viewed styles</h4>
            <ul className="text-sm">{report.activity.products.map((item) => (
              <li key={item._id}>{item.name ?? "Archived product"} · {item.views} views · {item.adds} adds to cart</li>
            ))}</ul>
          </>}
        </>}
        <h3 className="mt-5 font-medium">Top SKUs by units</h3>
        <ul>{report?.styles.map((row) => <li key={JSON.stringify(row._id)}>{row.name} · {row._id.sku} · {row.units} sold</li>)}</ul>
        <h3 className="mt-5 font-medium">In stock with no sales in 30 days</h3>
        <ul>{report?.slow.map((row) => <li key={row.sku}>{row.name} · {row.sku} · {row.stock} in stock</li>)}</ul>
      </section>
      <section>
        <h2 className="text-lg font-medium">Promo codes and bundles</h2>
        <p className="mt-1 text-sm">For a bundle offer, set a minimum unit count and choose the eligible clothing type.</p>
        <form onSubmit={createOffer} className="mt-3 grid gap-3 sm:grid-cols-2">
          <label>Code<input {...field("code")} required maxLength={24} /></label>
          <label>Name<input {...field("label")} required maxLength={100} /></label>
          <label>Discount<select {...field("kind")}><option value="percent">Percent off</option><option value="fixed">Fixed amount off</option></select></label>
          <label>Discount amount<input {...field("value")} required type="number" min="0.01" step={offer.kind === "fixed" ? "0.01" : "1"} /></label>
          <label>Minimum eligible spend<input {...field("minimum")} type="number" min="0" step="0.01" required /></label>
          <label>Minimum eligible units<input {...field("minimumItems")} type="number" min="1" required /></label>
          <label>Clothing type<select {...field("subCategory")}><option value="">All clothing</option>{["Topwear","Bottomwear","Winterwear"].map((item) => <option key={item}>{item}</option>)}</select></label>
          <label>Expires at<input {...field("expiry")} type="datetime-local" required /></label>
          <label>Maximum uses (0 = unlimited)<input {...field("limit")} type="number" min="0" required /></label>
          <button className="self-end bg-black p-2 text-white" disabled={busy}>Create offer</button>
        </form>
        <ul className="mt-5 space-y-2">
          {offers.map((item) => <li className="flex flex-wrap items-center gap-3 border p-2" key={item._id}>
            <strong>{item.code}</strong> {item.label} · {item.uses} used
            {item.active ? <button onClick={() => disable(item._id)} className="underline">Disable</button> : <span>Disabled</span>}
          </li>)}
        </ul>
      </section>
      <section>
        <h2 className="text-lg font-medium">Bulk prices and inventory</h2>
        <p className="mt-1 text-sm">Download the catalog, edit the price and stock columns, then preview. Linked sizes and colors share a product price.</p>
        <a className="mt-2 inline-block underline" href={base + "/catalog.csv"}>Download catalog CSV</a>
        <label className="mt-4 block">Upload updated CSV
          <input type="file" accept=".csv,text/csv" className="block" onChange={async (event) => {
            setPreview(null);
            const file = event.target.files?.[0];
            setCsv("");
            if (file && file.size <= 500000) setCsv(await file.text());
            else if (file) toast.error("Select a CSV smaller than 500 KB.");
          }} />
        </label>
        <div className="mt-3 flex gap-3">
          <button disabled={!csv || busy} className="border px-3 py-1" onClick={() => validateCsv(false)}>Preview updates</button>
          <button disabled={!preview || preview.applied || preview.errors.length > 0 || busy} className="border px-3 py-1" onClick={() => validateCsv(true)}>Apply updates</button>
        </div>
        {preview && <div role="status" className="mt-2">
          <p>{preview.rows} SKU rows across {preview.products} products. {preview.applied ? "Updates saved." : "Preview only."}</p>
          <ul>{preview.errors.map((error) => <li key={error}>{error}</li>)}</ul>
        </div>}
      </section>
    </div>
  );
}
