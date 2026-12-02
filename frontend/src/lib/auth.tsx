import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { User } from "../types";
import { api, getToken, setToken } from "./api";

interface AuthCtx {
  user: User | null; loading: boolean;
  login: (e: string, p: string) => Promise<void>;
  register: (b: { email: string; full_name: string; password: string; role: string }) => Promise<void>;
  logout: () => void;
}
const Ctx = createContext<AuthCtx>(null!);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(!!getToken());

  useEffect(() => {
    if (!getToken()) return;
    api.me().then(setUser).catch(() => setToken(null)).finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (e: string, p: string) => {
    const r = await api.login(e, p); setToken(r.access_token); setUser(r.user);
  }, []);
  const register = useCallback(async (b: Parameters<AuthCtx["register"]>[0]) => {
    const r = await api.register(b); setToken(r.access_token); setUser(r.user);
  }, []);
  const logout = useCallback(() => { api.me().catch(() => {}); setToken(null); setUser(null); }, []);

  return <Ctx.Provider value={{ user, loading, login, register, logout }}>{children}</Ctx.Provider>;
}
