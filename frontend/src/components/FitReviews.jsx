import { useEffect, useState } from "react";
import PropTypes from "prop-types";
import axios from "axios";
import { backendUrl } from "../config";

export default function FitReviews({ id }) {
  const [result, setResult] = useState(null);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    axios.get(backendUrl + "/api/product/" + id + "/fit-reviews", { signal: controller.signal })
      .then(({ data }) => setResult(data)).catch((error) => { if (!axios.isCancel(error)) setUnavailable(true); });
    return () => controller.abort();
  }, [id]);

  return (
    <section className="my-10 border-t pt-6">
      <h2 className="prata-regular text-2xl">Fit reviews</h2>
      {!result ? <p className="mt-3 text-sm">{unavailable ? "Fit reviews are temporarily unavailable." : "Loading fit reviews…"}</p> : (
        <>
          {result.tally.length ? (
            <ul className="my-4 flex flex-wrap gap-4 text-sm">
              {result.tally.map((row) => <li key={row._id}>{row._id} · {row.count}</li>)}
            </ul>
          ) : <p className="mt-3 text-sm">No verified fit reviews yet.</p>}
          {result.reviews.map((review) => <article key={review._id} className="border-t py-3 text-sm">
            <strong>{review.fit}</strong> · Size {review.size}{review.color && " · " + review.color} · Verified purchase
            {review.comment && <p className="mt-1 whitespace-pre-wrap">{review.comment}</p>}
          </article>)}
        </>
      )}
    </section>
  );
}
FitReviews.propTypes = { id: PropTypes.string.isRequired };
