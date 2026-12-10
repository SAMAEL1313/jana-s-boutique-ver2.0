import { useEffect, useState, type ComponentProps, type ReactNode } from "react";
import Link from "next/link";
import { ExclamationCircleIcon } from "@heroicons/react/24/solid";
import ThemeToggle from "@/components/ThemeToggle";
import Wordmark from "@/components/Wordmark";

/** Full-screen backdrop + card shared by every sign-in / password page. */
export default function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  const [fadeIn, setFadeIn] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setFadeIn(true), 50);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="fixed inset-0 z-[1000] flex overflow-y-auto bg-[url('/images/authbackground.jpg')] bg-cover bg-fixed bg-center p-4">
      <div className="fixed inset-0 bg-grove/65 dark:bg-black/70" />
      {/* z-10: on phones a tall card reaches the top corner and would cover it. */}
      <ThemeToggle className="absolute top-5 right-5 z-10 bg-surface/80" />

      <div
        className={`card relative m-auto w-full max-w-[420px] bg-surface/95 px-9 py-10 text-ink shadow-2xl backdrop-blur-sm transition-[opacity,transform] duration-700 ease-out ${fadeIn ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"}`}
      >
        <Link href="/" className="mb-6 flex justify-center" aria-label="Back to the shop">
          <Wordmark size="sm" />
        </Link>
        <h2 className="text-center font-display text-3xl font-medium">{title}</h2>
        <div className="mx-auto mt-3 mb-7 h-px w-12 bg-gold" />
        {children}
      </div>
    </div>
  );
}

export function AuthButton({ children, ...props }: ComponentProps<"button">) {
  return (
    <button {...props} className="btn mt-1 w-full">
      {children}
    </button>
  );
}

export function AuthMessage({ children, ok }: { children: ReactNode; ok?: boolean }) {
  if (ok) {
    return (
      <p role="status" className="mt-4 text-center text-sm text-moss">
        {children}
      </p>
    );
  }
  // Errors get a banner so a failed sign-in can't be missed.
  return (
    <p
      role="alert"
      className="mt-4 flex items-start gap-2 rounded-md border border-l-4 border-accent bg-accent/10 px-4 py-3 text-base font-semibold text-accent"
    >
      <ExclamationCircleIcon aria-hidden className="mt-0.5 size-5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

export function AuthLink({ children, ...props }: ComponentProps<"button">) {
  return (
    <button type="button" {...props} className="cursor-pointer rounded-sm text-accent underline-offset-4 hover:underline focus-visible:underline focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none">
      {children}
    </button>
  );
}
