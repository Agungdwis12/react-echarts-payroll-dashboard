import React, { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Loader2, LockKeyhole, UserRound } from "lucide-react";

import { useAuth } from "../../contexts/AuthContext";
import PasswordInput from "./PasswordInput";

const LoginForm: React.FC = () => {
  const [employeeId, setEmployeeId] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    setErrorMessage("");

    if (!employeeId.trim() || !password) {
      setErrorMessage("Employee ID dan password wajib diisi.");
      return;
    }

    try {
      setIsSubmitting(true);

      await login({
        employee_id: employeeId.trim(),
        password,
      });

      // Ambil role pengguna setelah login berhasil.
      // Role employee diarahkan ke My Performance.
      // Role admin diarahkan ke halaman Home.
      const currentUser = await fetch("/api/auth/me", {
        credentials: "include",
      }).then((response) => {
        if (!response.ok) {
          throw new Error("Gagal mengambil informasi pengguna.");
        }
        return response.json();
      });

      const role = currentUser.user?.role;

      if (role === "employee") {
        navigate("/dashboard/my-performance", { replace: true });
      } else if (role === "admin") {
        const requestedPath = location.state?.from?.pathname;

        navigate(requestedPath && requestedPath !== "/login" ? requestedPath : "/home", { replace: true });
      } else {
        setErrorMessage("Role pengguna tidak dikenali.");
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Login gagal. Silakan coba kembali.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <label className="mb-2 block text-sm font-medium text-slate-300">Employee ID</label>

        <div className="relative">
          <UserRound size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" />

          <input
            type="text"
            value={employeeId}
            onChange={(e) => setEmployeeId(e.target.value)}
            placeholder="Masukkan Employee ID"
            autoComplete="username"
            disabled={isSubmitting}
            required
            className="w-full rounded-xl border border-slate-600 bg-[#0d1727] py-3 pl-11 pr-4 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-blue-500 disabled:opacity-60"
          />
        </div>
      </div>

      <div>
        <label className="mb-2 block text-sm font-medium text-slate-300">Password</label>

        <div className="relative">
          <LockKeyhole size={18} className="absolute left-4 top-1/2 z-10 -translate-y-1/2 text-slate-500" />

          <div className="[&_input]:pl-11">
            <PasswordInput value={password} onChange={setPassword} disabled={isSubmitting} />
          </div>
        </div>
      </div>

      {errorMessage && <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{errorMessage}</div>}

      <button
        type="submit"
        disabled={isSubmitting}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSubmitting ? (
          <>
            <Loader2 size={18} className="animate-spin" />
            Memproses...
          </>
        ) : (
          "Login"
        )}
      </button>
    </form>
  );
};

export default LoginForm;
