import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import axios from "axios";
import { backendUrl } from "../config";

export default function PasswordReset() {
  const token = useLocation().hash.slice(1);
  const [value, setValue] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [finished, setFinished] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setPending(true);
    try {
      const action = token ? "reset" : "forgot";
      const body = token ? { token, password: value } : { email: value };
      const { data } = await axios.post(backendUrl + "/api/user/password/" + action, body, { timeout: 10000 });
      setMessage(data.message);
      setFinished(data.success);
    } catch (error) {
      setMessage(error.response?.data?.message || "Please try again later.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="mx-auto max-w-sm border-t py-10">
      <h1 className="text-2xl font-medium">{token ? "Choose a new password" : "Reset your password"}</h1>
      {!finished && <form onSubmit={submit} className="mt-5 flex flex-col gap-4">
        <label>{token ? "New password" : "Account email"}
          <input className="mt-1 block w-full border p-2" required type={token ? "password" : "email"}
            minLength={token ? 8 : undefined} autoComplete={token ? "new-password" : "email"}
            value={value} onChange={(event) => setValue(event.target.value)} />
        </label>
        <button disabled={pending} className="bg-black p-2 text-white">{token ? "Save password" : "Send reset link"}</button>
      </form>}
      {message && <p role="status" className="mt-4">{message}</p>}
      <Link to="/login" className="mt-5 inline-block underline">Back to sign in</Link>
    </section>
  );
}
