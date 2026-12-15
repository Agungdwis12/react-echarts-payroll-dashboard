import React, { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

interface PasswordInputProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

const PasswordInput: React.FC<PasswordInputProps> = ({ value, onChange, disabled = false }) => {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className="relative">
      <input
        type={showPassword ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Masukkan password"
        disabled={disabled}
        autoComplete="current-password"
        required
        className="w-full rounded-xl border border-slate-600 bg-[#0d1727] px-4 py-3 pr-12 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
      />

      <button
        type="button"
        onClick={() => setShowPassword((prev) => !prev)}
        disabled={disabled}
        aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
        className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-white disabled:opacity-50"
      >
        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
};

export default PasswordInput;
