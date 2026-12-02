import { useState, type FormEvent } from "react";
import { useRouter } from "next/router";
import AuthCard, { AuthButton, AuthMessage } from "@/components/AuthCard";
import Field from "@/components/Field";
import { api } from "@/lib/fetcher";

interface Props {
  title?: string;
  backHref?: string;
}

export default function ForgotPasswordForm({ title = "Forgot Password", backHref = "/auth" }: Props) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [ok, setOk] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email) {
      setOk(false);
      return setMessage("Please enter your registered email.");
    }

    setLoading(true);
    setMessage("");
    const data = await api<{ message: string }>("/api/auth/forgot-password", { body: { email } });
    setLoading(false);
    setOk(data.success);
    setMessage(data.message);
  };

  return (
    <AuthCard title={title}>
      <form className="flex flex-col gap-[15px]" onSubmit={handleSubmit}>
        <Field label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <AuthButton type="submit" disabled={loading}>
          {loading ? "Sending..." : "Send Reset Link"}
        </AuthButton>
      </form>

      {message && <AuthMessage ok={ok}>{message}</AuthMessage>}

      <p
        className="mt-[15px] cursor-pointer text-center text-sm text-muted underline"
        onClick={() => router.push(backHref)}
      >
        Back to login
      </p>
    </AuthCard>
  );
}
