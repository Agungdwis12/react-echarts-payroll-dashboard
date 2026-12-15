import type { User, LoginCredentials, LoginResponse } from "../types/auth";

const API_URL = import.meta.env.VITE_API_URL || "/api";

// LOGIN
export const loginUser = async (credentials: LoginCredentials): Promise<User> => {
  const response = await fetch(`${API_URL}/auth/login`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(credentials),
  });
  const result: LoginResponse = await response.json();
  if (!response.ok || !result.success) throw new Error(result.message || "Login gagal.");
  return result.user;
};

// CEK SESSION / USER LOGIN
export const getCurrentUser = async (): Promise<User | null> => {
  const response = await fetch(`${API_URL}/auth/me`, {
    method: "GET",
    credentials: "include",
    headers: { Accept: "application/json" },
  });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error("Gagal memeriksa session pengguna.");
  const result = await response.json();
  return result.user ?? null;
};

// UBAH PASSWORD
export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export const changePassword = async (payload: ChangePasswordPayload): Promise<void> => {
  const response = await fetch(`${API_URL}/auth/change-password`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(payload),
  });
  const result = await response.json();
  if (!response.ok || !result.success) {
    throw new Error(result.message || "Gagal memperbarui password.");
  }
};

// LOGOUT
export const logoutUser = async (): Promise<void> => {
  const response = await fetch(`${API_URL}/auth/logout`, {
    method: "POST",
    credentials: "include",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error("Logout gagal.");
};
