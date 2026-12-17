import React from "react";
import LoginForm from "../../components/auth/LoginForm";

const Login: React.FC = () => {
  return (
    <main
      className="
      flex min-h-screen w-full
      items-center justify-center
      bg-[#081426]
      px-3 py-3
      sm:px-5
    "
    >
      {/* LOGIN CONTAINER */}
      <div
        className="
        w-full max-w-[340px]
        rounded-2xl
        border border-[#263a55]
        bg-[#101f34]
        px-5 py-5
        shadow-2xl shadow-black/30
        sm:max-w-[360px]
        sm:px-6 sm:py-5
      "
      >
        {/* LOGO */}
        <div className="mb-3 flex justify-center">
          <img
            src="/icon-full.png"
            alt="Infomedia Nusantara"
            className="
              h-auto w-[155px]
              max-h-16
              object-contain
              sm:w-[175px]
            "
          />
        </div>

        {/* HEADER */}
        <div className="mb-4 text-center">
          <h1
            className="
            text-xl font-bold
            tracking-tight text-white
            sm:text-2xl
          "
          >
            Welcome Back
          </h1>

          <p className="mt-1 text-xs text-slate-400">Masuk ke akun Anda untuk mengakses dashboard.</p>
        </div>

        {/* LOGIN FORM */}
        <div
          className="
          w-full min-w-0
          [&_label]:!text-xs
          [&_input]:!h-10
          [&_input]:!py-2
          [&_input]:!text-xs
          [&_button[type=submit]]:!h-10
          [&_button[type=submit]]:!py-2
          [&_button[type=submit]]:!text-sm
        "
        >
          <LoginForm />
        </div>

        {/* FOOTER */}
        <div
          className="
          mt-4 border-t border-slate-800
          pt-3 text-center
        "
        >
          <p className="text-[10px] text-slate-500">© {new Date().getFullYear()} Payroll Operation</p>
        </div>
      </div>
    </main>
  );
};

export default Login;
