import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/router";
import { replaySplash } from "@/components/SplashScreen";
import { api } from "@/lib/fetcher";
import type { SessionUser } from "@/types";

interface AuthContextValue {
  currentUser: SessionUser | null;
  isLoggedIn: boolean;
  /** True until the initial session check finishes. */
  loading: boolean;
  /** Signs in and goes to `next` (already checked with safeNext), or the home page (replaying the splash) without one. */
  login: (user: SessionUser, next?: string | null) => void;
  logout: (redirectTo?: string) => Promise<void>;
  /** Replaces the signed-in user's details after they edit their account. */
  updateUser: (user: SessionUser) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<{ user: SessionUser | null }>("/api/auth/me").then((data) => {
      if (data.success) setCurrentUser(data.user);
      setLoading(false);
    });
  }, []);

  // Admins only browse the admin area.
  useEffect(() => {
    if (
      currentUser?.isAdmin &&
      !router.pathname.startsWith("/admin") &&
      router.pathname !== "/admindashboard"
    ) {
      router.replace("/admindashboard");
    }
  }, [currentUser, router]);

  const login = useCallback(
    (user: SessionUser, next: string | null = null) => {
      setCurrentUser(user);
      if (user.isAdmin) {
        router.replace("/admindashboard");
      } else if (next) {
        router.replace(next);
      } else {
        replaySplash();
        router.replace("/");
      }
    },
    [router]
  );

  const logout = useCallback(
    async (redirectTo = "/auth") => {
      await api("/api/auth/logout", { method: "POST" });
      // Leave the page first: protected pages redirect to login as soon as the
      // user is cleared, which would cancel this navigation.
      await router.replace(redirectTo);
      setCurrentUser(null);
    },
    [router]
  );

  return (
    <AuthContext.Provider
      value={{ currentUser, isLoggedIn: !!currentUser, loading, login, logout, updateUser: setCurrentUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
