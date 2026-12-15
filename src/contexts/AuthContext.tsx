import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

import type { User, LoginCredentials, AuthContextType } from "../types/auth";

import { loginUser, logoutUser, getCurrentUser } from "../services/authService";

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider = ({ children }: AuthProviderProps) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // Memeriksa session ketika aplikasi pertama kali dibuka
  const refreshUser = useCallback(async () => {
    try {
      const currentUser = await getCurrentUser();
      setUser(currentUser);
    } catch (error) {
      console.error("Gagal memeriksa autentikasi:", error);
      setUser(null);
      throw error;
    }
  }, []);

  // Login
  const login = async (credentials: LoginCredentials) => {
    const loggedInUser = await loginUser(credentials);
    setUser(loggedInUser);
  };

  // Logout
  const logout = async () => {
    try {
      await logoutUser();
    } finally {
      setUser(null);
    }
  };

  // Pemeriksaan session saat aplikasi dimuat
  useEffect(() => {
    let active = true;

    const initializeAuth = async () => {
      try {
        const currentUser = await getCurrentUser();

        if (active) {
          setUser(currentUser);
        }
      } catch (error) {
        console.error("Inisialisasi autentikasi gagal:", error);

        if (active) {
          setUser(null);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void initializeAuth();

    return () => {
      active = false;
    };
  }, []);

  const value: AuthContextType = {
    user,
    loading,
    isAuthenticated: !!user,
    login,
    logout,
    refreshUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

// Hook untuk menggunakan autentikasi
export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth harus digunakan di dalam AuthProvider");
  }

  return context;
};
