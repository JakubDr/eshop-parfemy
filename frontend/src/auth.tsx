/**
 * AuthProvider – drzi prihlaseneho uzivatele + token.
 *
 * Zivotni cyklus tokenu:
 *  1. Pri prvnim renderu overime `GET /api/auth/me` (pokud token neco drzi).
 *     Bez toho bychom muzli mit token ve storage, ale platnost neznat.
 *  2. Login/registrace ulozi token + uzivatele.
 *  3. Logout token smaze.
 *  4. Kdyzkoli backend vraci 401 (token vyprsel/neplatny), pres
 *     `setUnauthorizedHandler` se vola `logout` – aplikace tak nema "zombie"
 *     session, kde by vsechna volani padala.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { type Kontakt, updateProfile, fetchMe, login as apiLogin, register as apiRegister, setUnauthorizedHandler } from "./api";
import { clearToken, getToken, setToken } from "./tokenStore";
import type { LoginPayload, RegisterPayload, User } from "./types";

type Status = "loading" | "authed" | "anon";

interface AuthValue {
  status: Status;
  user: User | null;
  isAdmin: boolean;
  login: (payload: LoginPayload) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<void>;
  saveProfile: (kontakt: Kontakt) => Promise<Kontakt>;
  logout: () => void;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<Status>(getToken() ? "loading" : "anon");

  const overeni_tokenu = useCallback(async () => {
    if (!getToken()) {
      setStatus("anon");
      return;
    }
    try {
      const profile = await fetchMe();
      setUser(profile);
      setStatus("authed");
    } catch {
      clearToken();
      setUser(null);
      setStatus("anon");
    }
  }, []);

  const logout = useCallback(() => {
    clearToken();
    setUser(null);
    setStatus("anon");
  }, []);

  // pri prvnim renderu overit token + napojit globalni odhlazeni pri 401
  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearToken();
      setUser(null);
      setStatus("anon");
    });
    void overeni_tokenu();
    return () => setUnauthorizedHandler(null);
  }, [overeni_tokenu]);

  const prihlaseni = useCallback(async (payload: LoginPayload) => {
    const res = await apiLogin(payload);
    setToken(res.token);
    setUser(res.user);
    setStatus("authed");
  }, []);

  const registrace = useCallback(async (payload: RegisterPayload) => {
    const res = await apiRegister(payload);
    setToken(res.token);
    setUser(res.user);
    setStatus("authed");
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      status,
      user,
      isAdmin: user?.role === "admin",
      login: prihlaseni,
      register: registrace,
      async saveProfile(kontakt) {
        const updated = await updateProfile(kontakt);
        setUser((current) => current?.uzivatel_id === updated.uzivatel_id ? updated : current);
        return updated;
      },
      logout,
    }),
    [status, user, prihlaseni, registrace, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth musi byt pouzit uvnitr AuthProvider");
  return ctx;
}
