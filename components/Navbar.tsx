import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FaBars, FaChevronDown, FaSearch, FaShoppingBag, FaTimes } from "react-icons/fa";
import AccountMenu from "@/components/AccountMenu";
import CartSidebar from "@/components/CartSidebar";
import SearchSideBar from "@/components/SearchSideBar";
import ThemeToggle from "@/components/ThemeToggle";
import Wordmark from "@/components/Wordmark";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { useDismiss } from "@/lib/useDismiss";

const linkClass = "link-underline transition-colors hover:text-gold";
const iconClass = "cursor-pointer text-ink transition-colors hover:text-gold";
// An invisible 13px ring around a small icon button: a ~44px tap target without changing the layout.
const tapTarget = "relative after:absolute after:-inset-[13px] after:content-['']";
/** Round outlined icon button, matching the dark mode button. after: widens the tap target to ~44px. */
const roundIcon =
  "relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-line text-ink transition-colors after:absolute after:-inset-1 after:content-[''] hover:border-gold hover:text-gold";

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
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // True while the mouse is over the label or its menu: a click there keeps the menu open instead of toggling it shut.
  const hovering = useRef(false);
  const ref = useRef<HTMLDivElement>(null);
  const expanded = open && !closing;

  const show = () => {
    clearTimeout(closeTimer.current);
    setClosing(false);
    setOpen(true);
  };

  // Play the slide-up animation, then unmount the menu.
  const hide = () => {
    clearTimeout(closeTimer.current);
    setClosing(true);
    closeTimer.current = setTimeout(() => {
      setOpen(false);
      setClosing(false);
    }, 300);
  };

  useDismiss(ref, expanded, hide);

  return (
    // Desktop opens on hover. Click (keyboard, touch tablets) still toggles.
    <div
      ref={ref}
      className="relative"
      onMouseEnter={() => {
        hovering.current = true;
        show();
      }}
      onMouseLeave={() => {
        hovering.current = false;
        hide();
      }}
    >
      <button
        className={`${linkClass} flex cursor-pointer items-center gap-1.5 uppercase`}
        onClick={() => (expanded && !hovering.current ? hide() : show())}
        aria-expanded={expanded}
      >
        {label}
        <FaChevronDown size={9} className={`transition-transform duration-300 ${expanded ? "rotate-180" : ""}`} />
      </button>

      {open && (
        // Padding instead of a margin: the gap under the label stays part of the hover area,
        // so moving the mouse down to the menu doesn't close it.
        <div className="absolute top-full left-1/2 z-50 -translate-x-1/2 pt-3">
          <div
            className={`card w-44 overflow-hidden py-1 shadow-xl ${closing ? "animate-slideUp" : "animate-slideDown"}`}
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
        </div>
      )}
    </div>
  );
}

export default function Navbar() {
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
        className={`flex justify-center overflow-hidden transition-[max-height,padding,opacity] duration-500 motion-reduce:transition-none ${showTitle ? "max-h-24 pt-5 opacity-100" : "max-h-0 pt-0 opacity-0"}`}
      >
        <Link href={isAdmin ? "/admindashboard" : "/"} aria-label="Jana's Boutique home">
          <Wordmark />
        </Link>
      </div>

      {/* Main bar */}
      <div className="mx-auto flex max-w-[1400px] items-center justify-between px-6 py-4">
        <div className="flex w-40 items-center gap-3">
          <button
            type="button"
            className={`${tapTarget} cursor-pointer lg:hidden`}
            onClick={() => setIsMenuOpen((open) => !open)}
            aria-label={isMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={isMenuOpen}
            aria-controls="mobile-menu"
          >
            {isMenuOpen ? <FaTimes size={18} className={iconClass} /> : <FaBars size={18} className={iconClass} />}
          </button>
          <button type="button" className={roundIcon} onClick={() => setIsSearchOpen(true)} aria-label="Search">
            <FaSearch size={15} />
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

        <div className="flex w-40 items-center justify-end gap-3">
          <ThemeToggle />
          <AccountMenu onOpenBag={() => setIsCartOpen(true)} />
          {!isAdmin && (
            <button className={roundIcon} onClick={() => setIsCartOpen(true)} aria-label="Open cart">
              <FaShoppingBag size={16} />
              {cartItems.length > 0 && (
                <span className="absolute -top-2 -right-2.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-xs text-accent-ink">
                  {cartItems.length}
                </span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Phone and tablet menu. 9rem ≈ the header above it (142px with the wordmark showing), so the menu ends at the
          bottom of the screen and scrolls, also on landscape phones. dvh follows the phone's browser bars. */}
      {isMenuOpen && (
        <ul id="mobile-menu" className="max-h-[calc(100dvh-9rem)] overflow-y-auto border-t border-line px-6 py-3 lg:hidden">
          {NAV.map((entry) =>
            "items" in entry ? (
              <li key={entry.label} className="py-2">
                <p className="font-display text-sm font-semibold tracking-[0.2em] text-muted uppercase">{entry.label}</p>
                <ul className="mt-1 ml-4">
                  {entry.items.map((item) => (
                    <li key={item.href}>
                      <Link href={item.href} onClick={closeMenu} className="block py-2.5 transition-colors hover:text-gold">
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
                  className="block py-3 font-display text-sm font-semibold tracking-[0.2em] uppercase transition-colors hover:text-gold"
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
