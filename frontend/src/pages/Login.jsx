import { useContext, useState } from "react";
import { ShopContext } from "../context/ShopContext";
import axios from "axios";
import { toast } from "react-toastify";
import { Link, Navigate, useLocation } from "react-router-dom";
import { adminUrl } from "../config";

const Login = () => {
  const [currentState, setCurrentState] = useState("Login");
  const { token, setToken, backendUrl } = useContext(ShopContext);
  const { state } = useLocation();
  const nextPage = (["/place-order", "/orders"].includes(state?.next) || /^\/product\/[a-f0-9]{24}$/i.test(state?.next ?? "")) ? state.next : "/";

  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [requiresCode, setRequiresCode] = useState(false);
  const [pending, setPending] = useState(false);

  const onSubmitHandler = async (e) => {
    e.preventDefault();
    setPending(true);

    try {
      const signingUp = currentState === "Sign Up";
      const { data } = await axios.post(backendUrl + (signingUp ? "/api/user/register" : "/api/user/login"),
        signingUp ? { name, email, password } : { email, password, code },
        { withCredentials: true, timeout: 15000 });
      if (data.success && data.role === "admin") {
        const { data: session } = await axios.get(backendUrl + "/api/user/session", {
          withCredentials: true, timeout: 5000,
        });
        if (!session.admin) {
          toast.error("Your browser could not keep the admin session.");
          return;
        }
        setToken("");
        window.location.replace(adminUrl);
        return;
      }
      setRequiresCode(Boolean(data.requiresCode));
      if (data.success) setToken(data.token);
      else toast.error(data.message);
    } catch (error) {
      toast.error(error.response?.data?.message || error.message);
    } finally {
      setPending(false);
    }
  };

  if (token) return <Navigate to={nextPage} replace />;

  return (
    <form
      onSubmit={onSubmitHandler}
      className="flex flex-col items-center w-[90%] sm:max-w-96 m-auto mt-14 gap-4 text-gray-800"
    >
      <div className="inline-flex items-center gap-2 mb-2 mt-10">
        <h1 className="prata-regular text-3xl">{currentState === "Login" ? "Sign in to NEVER" : "Create your NEVER account"}</h1>
        <hr className="border-none h-[1.5px] w-8 border-gray-800" />
      </div>
      {currentState === "Login" ? (
        ""
      ) : (
        <input
          onChange={(e) => setName(e.target.value)}
          value={name}
          type="text"
          className="w-full px-3 py-2 border border-gray-800"
          placeholder="Name"
          aria-label="Name"
          autoComplete="name"
          required
        />
      )}
      <input
        onChange={(e) => {
          setEmail(e.target.value);
          setRequiresCode(false);
          setCode("");
        }}
        value={email}
        type="email"
        className="w-full px-3 py-2 border border-gray-800"
        placeholder="Email"
        aria-label="Email"
        autoComplete="email"
        required
      />
      <input
        onChange={(e) => setPassword(e.target.value)}
        value={password}
        type="password"
        className="w-full px-3 py-2 border border-gray-800"
        placeholder="Password"
        aria-label="Password"
        autoComplete={currentState === "Login" ? "current-password" : "new-password"}
        required
      />
      {currentState === "Login" && requiresCode && (
        <label className="w-full text-sm">
          Authenticator code
          <input className="mt-1 block w-full border px-3 py-2" value={code}
            onChange={(event) => setCode(event.target.value)} inputMode="numeric"
            autoComplete="one-time-code" pattern="[0-9]{6}" required />
        </label>
      )}
      <div className="w-full flex justify-end text-sm mt-[-8px]">
        {currentState === "Login" ? (
          <button type="button"
            onClick={() => setCurrentState("Sign Up")}
            className="cursor-pointer"
          >
            Create an account
          </button>
        ) : (
          <button type="button"
            onClick={() => setCurrentState("Login")}
            className="cursor-pointer"
          >
            Back to sign in
          </button>
        )}
      </div>
      <button disabled={pending} className="bg-black text-white px-8 py-2 mt-4 disabled:opacity-50">
        {currentState === "Login" ? "Sign In" : "Sign Up"}
      </button>
      {currentState === "Login" && <Link to="/reset-password" className="text-sm underline">Forgot your password?</Link>}
    </form>
  );
};

export default Login;
