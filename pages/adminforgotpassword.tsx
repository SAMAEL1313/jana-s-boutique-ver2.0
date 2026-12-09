import Link from "next/link";
import AuthCard from "@/components/AuthCard";

export default function AdminForgotPassword() {
  return (
    <AuthCard title="Admin Password">
      {/* How to change it (ADMIN_EMAIL / ADMIN_PASSWORD in .env) is in the README, not shown to visitors. */}
      <p className="text-center leading-relaxed">
        The admin password can&apos;t be reset from the website. Please ask the site owner to change it.
      </p>
      <p className="mt-6 text-center">
        <Link href="/adminlogin" className="text-accent underline-offset-4 hover:underline">
          Back to Admin Login
        </Link>
      </p>
    </AuthCard>
  );
}
