import { useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "services/api";

export default function SignIn() {
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const signIn = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const { data } = await api.post("/auth/login", {
        email: form.get("email"), password: form.get("password"),
      });
      localStorage.setItem("chefone_profile", JSON.stringify(data.user));
      localStorage.setItem("chefone_token", data.token);
      window.dispatchEvent(new Event("chefone-session"));
      navigate("/admin", { replace: true });
    } catch (err) {
      setError(err.error || "Sign-in is unavailable.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={signIn} className="my-16 grid w-full max-w-md gap-4">
      <h1 className="text-4xl font-bold text-navy-700 dark:text-white">Sign In</h1>
      <label className="grid gap-1 text-sm">Email
        <input className="rounded-xl border p-3 dark:bg-navy-800" type="email" name="email" autoComplete="username" required />
      </label>
      <label className="grid gap-1 text-sm">Password
        <input className="rounded-xl border p-3 dark:bg-navy-800" type="password" name="password" autoComplete="current-password" required />
      </label>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button disabled={busy} className="rounded-xl bg-brand-500 p-3 font-semibold text-white disabled:opacity-50">
        {busy ? "Signing in…" : "Sign In"}
      </button>
    </form>
  );
}
