import PropTypes from "prop-types";
import { useState } from "react";
import axios from "axios";
import { backendUrl } from "../config";
import { toast } from "react-toastify";

const Login = ({setToken}) => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [requiresCode, setRequiresCode] = useState(false);

  const onSubmitHandler = async (e) => {
    try {
      e.preventDefault();
      const response = await axios.post(backendUrl + "/api/user/admin", {
        email,
        password,
        code,
      });
    //   console.log(response);

    if(response.data.success){
         setToken("session")
    } else {
        setRequiresCode(Boolean(response.data.requiresCode));
        toast.error(response.data.message)
                      
    }
    } catch (error) {
        toast.error(error.response?.data?.message || error.message)

    }
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-gray-100">
      <div className="bg-white p-8 rounded-lg shadow-md w-full max-w-sm">
        <h1 className="text-2xl font-bold text-gray-800 mb-6 text-center">
          NEVER Admin
        </h1>
        <form action="" onSubmit={onSubmitHandler}>
          <div className="mb-5">
            <label className="text-sm font-medium text-gray-700 mb-2 block">
              Email Address
            </label>
            <input
              onChange={(e) => setEmail(e.target.value)}
              value={email}
              className="rounded-md w-full px-3 py-2 border border-gray-300 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              type="email"
              placeholder="your@email.com"
              required
            />
          </div>
          <div className="mb-5">
            <label className="text-sm font-medium text-gray-700 mb-2 block">
              Password
            </label>
            <input
              onChange={(e) => setPassword(e.target.value)}
              value={password}
              className="rounded-md w-full px-3 py-2 border border-gray-300 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              type="password"
              placeholder="Enter your password"
              required
            />
          </div>
          {requiresCode && <label className="mb-5 block text-sm">
            Authenticator code
            <input className="mt-2 block w-full border p-2" required value={code}
              onChange={(event) => setCode(event.target.value)} inputMode="numeric"
              autoComplete="one-time-code" pattern="[0-9]{6}" />
          </label>}
          <button
            type="submit"
            className="w-full bg-black text-white font-medium py-2 rounded-md transition duration-150"
          >
            Sign in
          </button>
        </form>
      </div>
    </div>
  );
};

Login.propTypes = { setToken: PropTypes.func.isRequired };

export default Login;
