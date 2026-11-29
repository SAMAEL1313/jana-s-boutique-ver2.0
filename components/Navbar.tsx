import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { FaBars, FaChevronDown, FaSearch, FaShoppingBag, FaTimes } from "react-icons/fa";
import AccountMenu from "@/components/AccountMenu";
import CartSidebar from "@/components/CartSidebar";
import SearchSideBar from "@/components/SearchSideBar";
import ThemeToggle from "@/components/ThemeToggle";
import Wordmark from "@/components/Wordmark";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";

const linkClass = "link-underline transition-colors hover:text-gold";
const iconClass = "cursor-pointer text-ink transition-colors hover:text-gold";

interface NavLink {
  href: string;
  label: string;
}

/** One list for both the desktop bar and the phone menu. An entry has a page or a group of sub-pages. */
const NAV: (NavLink | { label: string; items: NavLink[] })[] = [
  { href: "/tops", label: "Tops" },
  { href: "/bottoms", label: "Bottoms" },
  {
    label: "Vestments",
    items: [
      { href: "/vestments/capes", label: "Capes" },
      { href: "/vestments/cloaks", label: "Cloaks" },
      { href: "/vestments/robes", label: "Robes" },
    ],
  },
  {
    label: "Shoes",
    items: [
      { href: "/shoes/sandals", label: "Sandals" },
      { href: "/shoes/heels", label: "Heels" },
      { href: "/shoes/flats", label: "Flats" },
    ],
  },
  {
    label: "Accessories",
    items: [
      { href: "/accessories/handbags", label: "Handbags" },
      { href: "/accessories/earrings", label: "Earrings" },
      { href: "/accessories/necklace", label: "Necklaces" },
      { href: "/accessories/bracelets", label: "Bracelets" },
      { href: "/accessories/rings", label: "Rings" },
    ],
  },
  { href: "/dresses", label: "Dresses" },
  { href: "/perfumes", label: "Perfumes" },
];

interface DropdownProps {
  label: string;
  items: NavLink[];
}

function NavDropdown({ label, items }: DropdownProps) {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);

  const toggle = () => {
    if (open) {
      setClosing(true);
      setTimeout(() => {
        setOpen(false);
        setClosing(false);
      }, 300);
    } else {
      setOpen(true);
    }
  };

  return (
    <div className="relative">
      <button className={`${linkClass} flex cursor-pointer items-center gap-1.5 uppercase`} onClick={toggle}>
        {label}
        <FaChevronDown size={9} className={`transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
      </button>

      {(open || closing) && (
        <div
          className={`card absolute top-full left-1/2 z-50 mt-3 w-44 -translate-x-1/2 overflow-hidden py-1 shadow-xl ${closing ? "animate-slideUp" : "animate-slideDown"}`}
        >
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="block px-4 py-2 font-serif text-base tracking-normal normal-case transition-colors hover:bg-surface-2 hover:text-gold"
            >
              {item.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Navbar() {
  const router = useRouter();
  const { currentUser } = useAuth();
  const { cartItems } = useCart();
  const isAdmin = !!currentUser?.isAdmin;

  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const closeMenu = () => setIsMenuOpen(false);

  // Collapse the wordmark when scrolling down, show it again near the top.
  const [showTitle, setShowTitle] = useState(true);
  const lastScrollY = useRef(0);

  useEffect(() => {
    const threshold = 150;
    const handleScroll = () => {
      const current = window.scrollY;
      if (current > lastScrollY.current) setShowTitle(false);
      else if (current < threshold) setShowTitle(true);
      lastScrollY.current = current;
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <nav className="fixed top-0 left-0 z-50 w-full border-b border-line text-ink">
      {/* The blur lives on this layer, not on <nav>: a backdrop-filter on <nav> would make it the containing
          block of the fixed bag and search panels, so they'd be as tall as the navbar instead of the screen. */}
      <div aria-hidden className="absolute inset-0 -z-10 bg-paper/90 backdrop-blur-md transition-colors" />

      {/* Wordmark */}
      <div
        className={`flex justify-center overflow-hidden transition-all duration-500 ${showTitle ? "max-h-24 pt-5 opacity-100" : "max-h-0 pt-0 opacity-0"}`}
      >
        <Link href={isAdmin ? "/admindashboard" : "/"} aria-label="Jana's Boutique home">
          <Wordmark />
        </Link>
      </div>

      {/* Main bar */}
      <div className="mx-auto flex max-w-[1400px] items-center justify-between px-6 py-4">
        <div className="flex w-32 items-center gap-5">
          <button
            type="button"
            className="cursor-pointer lg:hidden"
            onClick={() => setIsMenuOpen((open) => !open)}
            aria-label={isMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={isMenuOpen}
            aria-controls="mobile-menu"
          >
            {isMenuOpen ? <FaTimes size={18} className={iconClass} /> : <FaBars size={18} className={iconClass} />}
          </button>
          <button type="button" className="cursor-pointer" onClick={() => setIsSearchOpen(true)} aria-label="Search">
            <FaSearch size={18} className={iconClass} />
          </button>
        </div>

        {/* The full row needs about 1000px, so below lg the categories move into the menu. */}
        <div className="hidden items-center gap-8 font-display text-sm font-semibold tracking-[0.2em] uppercase lg:flex">
          {NAV.map((entry) =>
            "items" in entry ? (
              <NavDropdown key={entry.label} label={entry.label} items={entry.items} />
            ) : (
              <Link key={entry.href} href={entry.href} className={linkClass}>
                {entry.label}
              </Link>
            )
          )}
        </div>

        <div className="flex w-32 items-center justify-end gap-5">
          <ThemeToggle />
          <AccountMenu onOpenBag={() => setIsCartOpen(true)} />
          {!isAdmin && (
            <button
              className="relative cursor-pointer"
              // Guests can browse, but the bag needs an account.
              onClick={() => (currentUser ? setIsCartOpen(true) : router.push("/auth?form=login"))}
              aria-label="Open cart"
            >
              <FaShoppingBag size={20} className={iconClass} />
              {cartItems.length > 0 && (
                <span className="absolute -top-2 -right-2.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-accent px-1 text-[10px] text-accent-ink">
                  {cartItems.length}
                </span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Phone and tablet menu */}
      {isMenuOpen && (
        <ul id="mobile-menu" className="max-h-[70vh] overflow-y-auto border-t border-line px-6 py-3 lg:hidden">
          {NAV.map((entry) =>
            "items" in entry ? (
              <li key={entry.label} className="py-2">
                <p className="font-display text-sm font-semibold tracking-[0.2em] text-muted uppercase">{entry.label}</p>
                <ul className="mt-1 ml-4">
                  {entry.items.map((item) => (
                    <li key={item.href}>
                      <Link href={item.href} onClick={closeMenu} className="block py-1.5 transition-colors hover:text-gold">
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </li>
            ) : (
              <li key={entry.href}>
                <Link
                  href={entry.href}
                  onClick={closeMenu}
                  className="block py-2 font-display text-sm font-semibold tracking-[0.2em] uppercase transition-colors hover:text-gold"
                >
                  {entry.label}
                </Link>
              </li>
            )
          )}
        </ul>
      )}

      {isCartOpen && !isAdmin && <CartSidebar onClose={() => setIsCartOpen(false)} />}
      {isSearchOpen && <SearchSideBar onClose={() => setIsSearchOpen(false)} />}
    </nav>
  );
}
