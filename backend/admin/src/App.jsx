import { useCallback, useEffect, useState } from "react";
import Navbar from "./components/Navbar";
import Sidebar from "./components/Sidebar";
import { Navigate, Route, Routes } from "react-router-dom";
import Add from "./pages/Add";
import List from "./pages/List";
import StoreOperations from "./pages/StoreOperations";
import Orders from "./pages/Orders";
import Login from "./components/Login";
import { ToastContainer, toast } from "react-toastify";
import axios from "axios";
import { backendUrl } from "./config";

const App = () => {
  const [token, setToken] = useState(null);
  const signOut = useCallback(async () => {
    try {
      await axios.post(backendUrl + "/api/user/admin/logout");
      setToken("");
    } catch {
      toast.error("Could not sign out. Try again.");
    }
  }, []);

  useEffect(() => {
    localStorage.removeItem("adminToken");
    const controller = new AbortController();
    axios.get(backendUrl + "/api/user/admin/session", { signal: controller.signal })
      .then(() => setToken("session")).catch((error) => {
        if (!axios.isCancel(error)) setToken("");
      });
    return () => controller.abort();
  }, []);

  return (
    <div className="bg-gray-50 min-h-screen">
      <ToastContainer/>
      {token === null ? <p className="p-6" role="status">Checking your NEVER admin session…</p> : token === "" ?
        <Login setToken={setToken} />
       : 
        <>
          <Navbar setToken={signOut}/>
          <hr />
          <div className="flex w-full">
            <Sidebar />
            <div className="w-[70%] mx-auto ml-[max(5vw,25px)] my-8 text-gray-600 text-base">
              <Routes>
                <Route index element={<Navigate to="/add" replace />} />
                <Route path="/add" element={<Add token={token}/>} />
                <Route path="/list" element={<List token={token}/>} />
                <Route path="/operations" element={<StoreOperations />} />
                <Route path="/orders" element={<Orders token={token}/>} />
              </Routes>
            </div>
          </div>
        </>
      }
    </div>
  );
};

export default App;
