import React from "react";
import LoginForm from "../../components/auth/LoginForm";

const Login: React.FC = () => {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0d1727] px-4 py-8">
      <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#17263b] p-8 shadow-xl">
        <div className="mb-8 text-center">
          <div className="mb-4 flex justify-center">
            <div className="rounded-2xl bg-blue-600/15 p-4">
              <div className="text-3xl font-bold text-blue-400">P</div>
            </div>
          </div>

          <h1 className="mb-2 text-2xl font-bold text-white">Payroll Management System</h1>

          <p className="text-sm text-slate-400">Silakan login menggunakan akun yang telah diberikan.</p>
        </div>

        <LoginForm />

        <p className="mt-8 text-center text-xs text-slate-500">Payroll Management System</p>
      </div>
    </div>
  );
};

export default Login;
