import PropTypes from "prop-types";

export function TrackingEditor({ order, disabled, save }) {
  return <form className="mt-2 grid w-full max-w-xs gap-2 text-left text-sm" onSubmit={(event) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    save({ trackingNumber: fields.get("trackingNumber").trim(), trackingLink: fields.get("trackingLink").trim() });
  }}>
    <label>Carrier tracking number
      <input name="trackingNumber" className="block w-full border p-1" defaultValue={order.trackingNumber} maxLength={100} />
    </label>
    <label>Carrier tracking URL
      <input name="trackingLink" className="block w-full border p-1" type="url" placeholder="https://…" defaultValue={order.trackingLink} maxLength={500} />
    </label>
    <button type="submit" disabled={disabled} className="justify-self-end border px-2 py-1">Save tracking</button>
  </form>;
}

export function ReturnRequests({ order, disabled, resolve }) {
  const currency = order.currency === "inr" ? "₹" : "$";
  return order.returns?.map((entry) => (
    <div key={entry.id} className="mt-3 space-y-1 rounded border p-2 text-sm">
      <p><strong>{order.items[entry.line]?.name}</strong> · Return {entry.status.toLowerCase()} · Qty {entry.quantity}</p>
      <p>{entry.reason}</p>
      {entry.status === "Requested" && <div className="flex flex-wrap gap-2">
        <button type="button" disabled={disabled} className="border px-2 py-1"
          onClick={() => resolve({ returnId: entry.id, action: "receive", restock: true })}>Receive and restock</button>
        <button type="button" disabled={disabled} className="border px-2 py-1"
          onClick={() => resolve({ returnId: entry.id, action: "receive", restock: false })}>Receive without restocking</button>
        <button type="button" disabled={disabled} className="border px-2 py-1"
          onClick={() => resolve({ returnId: entry.id, action: "decline" })}>Decline</button>
      </div>}
      {entry.status === "Received" && order.payment && entry.refundDueCents > 0 && <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
        event.preventDefault();
        const reference = new FormData(event.currentTarget).get("reference");
        resolve({ returnId: entry.id, action: "refund", reference });
      }}>
        <label>Refund reference for {currency}{(entry.refundDueCents / 100).toFixed(2)}
          <input name="reference" className="block border p-1" maxLength={120} required />
        </label>
        <button disabled={disabled} className="border px-2 py-1">Record completed refund</button>
      </form>}
      {entry.refund && <p>Refund recorded · {currency}{(entry.refund.amountCents / 100).toFixed(2)} · {entry.refund.reference}</p>}
    </div>
  ));
}

TrackingEditor.propTypes = {
  order: PropTypes.shape({ trackingNumber: PropTypes.string, trackingLink: PropTypes.string }).isRequired,
  disabled: PropTypes.bool,
  save: PropTypes.func.isRequired,
};

ReturnRequests.propTypes = {
  order: PropTypes.shape({
    currency: PropTypes.string, payment: PropTypes.bool,
    items: PropTypes.arrayOf(PropTypes.shape({ name: PropTypes.string })).isRequired,
    returns: PropTypes.arrayOf(PropTypes.shape({
      id: PropTypes.string, line: PropTypes.number, status: PropTypes.string, quantity: PropTypes.number,
      reason: PropTypes.string, refundDueCents: PropTypes.number,
      refund: PropTypes.shape({ amountCents: PropTypes.number, reference: PropTypes.string }),
    })),
  }).isRequired,
  disabled: PropTypes.bool,
  resolve: PropTypes.func.isRequired,
};
