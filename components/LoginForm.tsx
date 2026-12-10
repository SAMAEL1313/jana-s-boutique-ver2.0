import { useState, type ChangeEvent, type FormEvent } from "react";
import { FcGoogle } from "react-icons/fc";
import { useRouter } from "next/router";
import AuthCard, { AuthButton, AuthLink, AuthMessage } from "@/components/AuthCard";
import Field from "@/components/Field";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/fetcher";
import { safeNext } from "@/lib/nextPath";
import type { SessionUser } from "@/types";

const GOOGLE_ERRORS: Record<string, string> = {
  google_unavailable: "Google sign-in isn't set up yet. Please sign in with your email and password.",
  google_failed: "Google sign-in didn't work. Please try again.",
  google_admin: "The admin signs in on the admin login page.",
};

export default function LoginForm({ onSwitchToRegister }: { onSwitchToRegister: () => void }) {
  const router = useRouter();
  const { login } = useAuth();
  const [formData, setFormData] = useState({ email: "", password: "" });
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const handleChange = (e: ChangeEvent<HTMLInputElement>) =>
    setFormData({ ...formData, [e.target.name]: e.target.value });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    const data = await api<{ user: SessionUser }>("/api/auth/login", { body: formData });
    setLoading(false);

    if (data.success) login(data.user, safeNext(router.query.next));
    else setMessage(data.message || "Invalid email or password.");
  };

  return (
    <AuthCard title="Sign In">
      <form className="flex flex-col gap-[15px]" onSubmit={handleSubmit}>
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="username"
          value={formData.email}
          onChange={handleChange}
          required
        />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          value={formData.password}
          onChange={handleChange}
          required
        />
        {/* Right under the password field, where people look for it when sign-in fails. */}
        {/* Same size as the admin login page's link. */}
        <div className="-mt-2 text-right">
          <AuthLink onClick={() => router.push("/forgotpassword")}>
            Forgot your password?
          </AuthLink>
        </div>
        <AuthButton type="submit" disabled={loading}>
          {loading ? "Signing in..." : "Sign In"}
        </AuthButton>
      </form>

      <div className="my-4 flex items-center gap-3 text-xs text-muted" aria-hidden>
        <span className="h-px flex-1 bg-line" />
        or
        <span className="h-px flex-1 bg-line" />
      </div>
      {/* A plain link: the server sends the browser to Google and back. */}
      <a
        href={`/api/auth/google?${new URLSearchParams({ next: safeNext(router.query.next) ?? "/" })}`}
        className="btn-outline flex w-full items-center justify-center gap-2"
      >
        <FcGoogle aria-hidden size={18} />
        Continue with Google
      </a>

      {(message || GOOGLE_ERRORS[String(router.query.error)]) && (
        <AuthMessage>{message || GOOGLE_ERRORS[String(router.query.error)]}</AuthMessage>
      )}

      <p className="mt-[15px] text-center text-sm text-muted">
        Don&apos;t have an account yet? <AuthLink onClick={onSwitchToRegister}>Sign up</AuthLink>
        <br />
        <span className="mt-1 inline-block">
          <AuthLink onClick={() => router.push("/adminlogin")}>Login as Admin</AuthLink>
        </span>
      </p>
    </AuthCard>
  );
}
