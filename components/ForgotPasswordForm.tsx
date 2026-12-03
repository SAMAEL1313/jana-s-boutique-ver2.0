import { useState, type FormEvent } from "react";
import Link from "next/link";
import AuthCard, { AuthButton, AuthMessage } from "@/components/AuthCard";
import Field from "@/components/Field";
import { api } from "@/lib/fetcher";

interface Props {
  title?: string;
  backHref?: string;
}

export default function ForgotPasswordForm({ title = "Forgot Password", backHref = "/auth?form=login" }: Props) {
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

      <p className="mt-[5px] text-center text-sm">
        <Link href={backHref} className="inline-block py-2.5 text-muted underline hover:text-gold">
          Back to login
        </Link>
      </p>
    </AuthCard>
  );
}
