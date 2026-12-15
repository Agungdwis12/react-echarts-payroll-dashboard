import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, KeyRound, Eye, EyeOff, CheckCircle2 } from "lucide-react";
import { changePassword } from "../../services/authService";

const ChangePassword: React.FC = () => {
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!currentPassword || !newPassword || !confirmPassword) {
      setError("Semua field password wajib diisi.");
      return;
    }

    if (newPassword.length < 8) {
      setError("Password baru minimal 8 karakter.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Konfirmasi password tidak cocok.");
      return;
    }

    if (currentPassword === newPassword) {
      setError("Password baru harus berbeda dari password lama.");
      return;
    }

    try {
      setLoading(true);

      await changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });

      setSuccess("Password berhasil diperbarui.");

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengubah password.");
    } finally {
      setLoading(false);
    }
  };

  const inputClass = "w-full rounded-lg border border-[#344b67] bg-[#101e30] px-3 py-2 text-sm text-white placeholder-[#71849c] outline-none transition focus:border-blue-400 focus:ring-1 focus:ring-blue-400";

  const labelClass = "mb-1.5 block text-xs font-medium text-[#c3d0df]";

  return (
    <div className="min-h-screen bg-[#0b1625] px-4 py-6 text-white">
      <div className="mx-auto max-w-xl">
        {/* Header */}
        <button type="button" onClick={() => navigate(-1)} className="mb-5 flex items-center gap-2 text-xs text-[#9aabc0] transition hover:text-white">
          <ArrowLeft size={15} />
          Kembali
        </button>

        {/* Card */}
        <div className="rounded-xl border border-[#253a53] bg-[#101e30] p-5 shadow-xl sm:p-6">
          {/* Title */}
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1b417e]/40">
              <KeyRound size={18} className="text-[#72aaff]" />
            </div>

            <div>
              <h1 className="text-xl font-semibold text-white">Ubah Password</h1>
              <p className="mt-0.5 text-xs text-[#8397b0]">Perbarui password akun kamu secara berkala.</p>
            </div>
          </div>

          {/* Alert Error */}
          {error && <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-xs text-red-300">{error}</div>}

          {/* Alert Success */}
          {success && (
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-green-500/30 bg-green-500/10 px-3 py-2.5 text-xs text-green-300">
              <CheckCircle2 size={15} />
              {success}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Current Password */}
            <div>
              <label className={labelClass}>Password Saat Ini</label>

              <div className="relative">
                <input type={showCurrent ? "text" : "password"} value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder="Masukkan password saat ini" autoComplete="current-password" className={inputClass} />

                <button type="button" onClick={() => setShowCurrent(!showCurrent)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8397b0] hover:text-white">
                  {showCurrent ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {/* New Password */}
            <div>
              <label className={labelClass}>Password Baru</label>

              <div className="relative">
                <input type={showNew ? "text" : "password"} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Masukkan password baru" autoComplete="new-password" className={inputClass} />

                <button type="button" onClick={() => setShowNew(!showNew)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8397b0] hover:text-white">
                  {showNew ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>

              <p className="mt-1.5 text-[11px] text-[#8397b0]">Minimal 8 karakter.</p>
            </div>

            {/* Confirm Password */}
            <div>
              <label className={labelClass}>Konfirmasi Password Baru</label>

              <div className="relative">
                <input type={showConfirm ? "text" : "password"} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Ulangi password baru" autoComplete="new-password" className={inputClass} />

                <button type="button" onClick={() => setShowConfirm(!showConfirm)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8397b0] hover:text-white">
                  {showConfirm ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {/* Submit */}
            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={loading}
                className="rounded-lg bg-gradient-to-r from-[#1b417e] to-[#24549a] px-5 py-2 text-sm font-medium text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? "Menyimpan..." : "Simpan Password"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default ChangePassword;
