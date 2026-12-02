import { useState } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { toast } from "react-toastify";
import { useAuth } from "../context/AuthContext";
import { getUserByEmail } from "../services/userService";

function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!email.trim() || !password) {
      const msg = "Please enter email and password";
      setError(msg);
      toast.warning(msg);
      return;
    }

    try {
      setIsSubmitting(true);

      const loggedInUser = await getUserByEmail(
        email.trim().toLowerCase()
      );

      if (!loggedInUser || loggedInUser.password !== password) {
        const msg = "Invalid email or password";
        setError(msg);
        toast.error(msg);
        return;
      }

      if (loggedInUser.isBlocked) {
        const msg = "Your account has been blocked by the admin. Please contact support.";
        setError(msg);
        toast.error(msg);
        return;
      }

      const userData = {
        id: loggedInUser.id || loggedInUser.email,
        name: loggedInUser.name,
        email: loggedInUser.email,
        phone: loggedInUser.phone,
        address: loggedInUser.address || null,
      };

      login(userData);
      toast.success(`Welcome back, ${loggedInUser.name}!`);

      const targetPath = location.state?.from?.pathname || "/";
      navigate(targetPath, { replace: true });
    } catch (err) {
      console.error("Login error:", err);
      const msg = "Login failed. Please check your backend connection and try again.";
      setError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-black px-4 py-12 relative overflow-hidden text-white">
      {/* Background Glows (Matching Admin Login) */}
      <div className="absolute top-1/4 -left-20 w-80 h-80 bg-red-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 -right-20 w-80 h-80 bg-red-800/10 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl p-8 relative z-10">
        {/* Brand Logo - Standalone (No Navbar Needed) */}
        <div className="text-center mb-8">
          <div
            onClick={() => navigate("/")}
            className="inline-flex items-center gap-2 select-none mb-2 cursor-pointer"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-600 font-black text-white shadow-lg shadow-red-600/40">
              A
            </span>
            <h1 className="text-3xl font-black tracking-tight">
              <span className="text-white">ATHLETI</span>
              <span className="text-red-500">X</span>
            </h1>
          </div>
          <p className="text-zinc-400 text-xs font-semibold tracking-wider uppercase">
            Athlete Sign In
          </p>
        </div>

        <div className="mb-6">
          <h2 className="text-xl font-bold text-white">
            Sign In to Your Account
          </h2>
          <p className="text-zinc-400 text-xs mt-1">
            Access your orders, wishlist, and tournament-grade gear.
          </p>
        </div>

        {error && (
          <div className="mb-4 bg-red-500/10 border border-red-500/30 text-red-400 rounded-lg p-3 text-xs flex items-center gap-2">
            <span className="font-bold">✕</span> {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-zinc-300 uppercase tracking-wider mb-2">
              Email Address
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="e.g. alex@example.com"
              className="w-full bg-zinc-800/80 border border-zinc-700 text-white rounded-lg px-4 py-3 text-sm outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500 transition"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-300 uppercase tracking-wider mb-2">
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full bg-zinc-800/80 border border-zinc-700 text-white rounded-lg px-4 py-3 text-sm outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500 transition"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-red-600 hover:bg-red-700 active:bg-red-800 text-white font-bold py-3 px-4 rounded-lg text-sm tracking-wide transition duration-200 shadow-lg shadow-red-600/30 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 mt-2"
          >
            {isSubmitting ? (
              <>
                <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                <span>Signing In...</span>
              </>
            ) : (
              "Sign In to AthletiX"
            )}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-zinc-400 font-medium">
          Don't have an account?{" "}
          <Link
            to="/register"
            className="font-bold text-red-500 hover:text-white transition"
          >
            Create an Account
          </Link>
        </p>

        <div className="text-center mt-4">
          <Link
            to="/"
            className="text-xs text-zinc-500 hover:text-white transition inline-flex items-center gap-1"
          >
            ← Return to Store
          </Link>
        </div>
      </div>
    </div>
  );
}

export default Login;
