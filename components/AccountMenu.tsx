import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { BsPerson } from "react-icons/bs";
import { FaChevronDown } from "react-icons/fa";
import { useAuth } from "@/context/AuthContext";
import { signInPath } from "@/lib/nextPath";
import { useDismiss } from "@/lib/useDismiss";

const itemClass =
  "block w-full cursor-pointer rounded-sm px-3 py-2 text-left font-serif text-base text-ink transition-colors hover:bg-surface-2 hover:text-accent";

interface Props {
  /** Opens the shopping bag; the item is hidden when not given. */
  onOpenBag?: () => void;
}

/** Account icon with a dropdown of options for guests, customers and the admin. */
export default function AccountMenu({ onOpenBag }: Props) {
  const router = useRouter();
  const { currentUser, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const close = () => setOpen(false);
  useDismiss(ref, open, close);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        // after: an invisible 4px ring makes the 36px circle a ~44px tap target without changing the layout.
        className="group relative flex cursor-pointer items-center gap-1 text-ink transition-colors after:absolute after:-inset-1 after:content-[''] hover:text-gold"
        aria-label="Account menu"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        {/* Round outline like the dark mode button next to it. */}
        <span className="flex h-9 w-9 items-center justify-center rounded-full border border-line transition-colors group-hover:border-gold">
          <BsPerson size={18} />
        </span>
        <FaChevronDown size={9} className={`transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div
          role="menu"
          className="card animate-slideDown absolute top-full right-0 z-50 mt-3 flex w-60 flex-col gap-0.5 p-2 tracking-normal normal-case shadow-xl"
        >
          <div className="mb-1 border-b border-line px-3 pt-1 pb-2">
            {currentUser ? (
              <>
                <p className="font-display text-lg leading-tight font-semibold">Hi, {currentUser.firstName}</p>
                <p className="truncate text-sm text-muted">{currentUser.email}</p>
              </>
            ) : (
              <>
                <p className="font-display text-lg leading-tight font-semibold">Welcome</p>
                <p className="text-sm text-muted">Sign in to shop and order.</p>
              </>
            )}
          </div>

          {!currentUser && (
            <>
              <Link href={signInPath(router.asPath)} onClick={close} className={itemClass} role="menuitem">
                Sign in
              </Link>
              <Link href={signInPath(router.asPath, "register")} onClick={close} className={itemClass} role="menuitem">
                Create account
              </Link>
            </>
          )}

          {currentUser && !currentUser.isAdmin && (
            <>
              <Link href="/profile" onClick={close} className={itemClass} role="menuitem">
                My orders
              </Link>
              <Link href="/profile?tab=account" onClick={close} className={itemClass} role="menuitem">
                Account settings
              </Link>
              {onOpenBag && (
                <button
                  onClick={() => {
                    // Focus the account button first: this item disappears with the menu, and the bag returns focus to
                    // whatever had it when it opened.
                    ref.current?.querySelector("button")?.focus();
                    close();
                    onOpenBag();
                  }}
                  className={itemClass}
                  role="menuitem"
                >
                  My bag
                </button>
              )}
            </>
          )}

          {currentUser?.isAdmin && (
            <Link href="/admindashboard" onClick={close} className={itemClass} role="menuitem">
              Dashboard
            </Link>
          )}

          {currentUser && (
            <div className="mt-1 border-t border-line pt-1">
              <button
                onClick={() => {
                  close();
                  logout(currentUser.isAdmin ? "/adminlogin" : "/");
                }}
                className={itemClass}
                role="menuitem"
              >
                Sign out
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
