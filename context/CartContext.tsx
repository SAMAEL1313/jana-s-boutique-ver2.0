import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useAuth } from "@/context/AuthContext";
import { sameLine, withFreshStock, withLine, type CartChange } from "@/lib/cart";
import { api } from "@/lib/fetcher";
import type { CartItem, Product } from "@/types";

// Carts used to live in localStorage under this key; they're now saved on the account.
const LEGACY_STORAGE_KEY = "cart";

interface CartContextValue {
  cartItems: CartItem[];
  /** True until we know who is signed in and, for a customer, their saved bag is here (or failed to load). */
  loading: boolean;
  /** Loading the saved bag failed. The bag can't be changed until `retry` loads it, so it is never overwritten. */
  failed: boolean;
  retry: () => void;
  /** True when a signed-in customer can add to the bag (guests and the admin can't). */
  canShop: boolean;
  /**
   * Puts the product in the bag, never above its stock. "set" makes the line exactly `quantity` (Buy Now).
   * Returns false, changing nothing, if the visitor can't shop or the bag isn't loaded.
   */
  addToCart: (product: Product, quantity?: number, size?: string | null, mode?: "add" | "set") => boolean;
  setQuantity: (item: Pick<CartItem, "id" | "size">, quantity: number) => void;
  removeFromCart: (item: Pick<CartItem, "id" | "size">) => void;
  /** Empties the bag on screen only: checkout has already emptied the saved one. */
  clearCart: () => void;
  /** Fetches the current stock and prices of the bag's lines; quantities are kept. */
  refreshStock: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { currentUser, loading: authLoading } = useAuth();
  const userId = currentUser && !currentUser.isAdmin ? currentUser.id : null;

  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  // The user whose saved bag is in `cartItems`; edits are only allowed (and saved) once it's loaded.
  const [loadedFor, setLoadedFor] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  // Bumped by retry() to load the bag again.
  const [attempt, setAttempt] = useState(0);
  // Each change is sent on its own and they run one after another, in order.
  const queue = useRef<Promise<void>>(Promise.resolve());
  // Changes sent but not answered yet. The server's bag is shown only when this is 0,
  // so an answer to an older change never undoes a newer one on screen.
  const pending = useRef(0);
  // Whose bag this tab holds now; a change queued for someone else is dropped.
  const owner = useRef<number | null>(null);

  useEffect(() => {
    try {
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  // Load the signed-in customer's bag; empty it when they sign out.
  useEffect(() => {
    setCartItems([]);
    setLoadedFor(null);
    setFailed(false);
    owner.current = userId;
    if (userId === null) return;

    let cancelled = false;
    // After any change still running, so the bag we load includes it.
    queue.current.then(() => api<{ items: CartItem[] }>("/api/cart")).then((data) => {
      if (cancelled) return;
      if (!data.success) {
        console.error("Failed to load bag:", data.message);
        setFailed(true);
        return;
      }
      setCartItems(data.items);
      setLoadedFor(userId);
    });
    return () => {
      cancelled = true;
    };
  }, [userId, attempt]);

  // Coming back to this tab: show what another tab (or device) changed meanwhile.
  useEffect(() => {
    if (userId === null || loadedFor !== userId) return;
    const reload = () => {
      if (document.visibilityState !== "visible" || pending.current > 0) return;
      api<{ items: CartItem[] }>("/api/cart").then((data) => {
        if (data.success && owner.current === userId && pending.current === 0) setCartItems(data.items);
      });
    };
    window.addEventListener("focus", reload);
    document.addEventListener("visibilitychange", reload);
    return () => {
      window.removeEventListener("focus", reload);
      document.removeEventListener("visibilitychange", reload);
    };
  }, [userId, loadedFor]);

  /** Saves one line change. The screen already shows it; the server's answer (stock caps, the other tab's lines) replaces it. */
  const send = (change: CartChange) => {
    const uid = userId;
    pending.current += 1;
    queue.current = queue.current.then(async () => {
      let refused = false;
      try {
        if (owner.current !== uid) return;
        const data = await api<{ items: CartItem[] }>("/api/cart", { method: "PATCH", body: change });
        if (owner.current !== uid) return;
        if (data.success) {
          if (pending.current === 1) setCartItems(data.items);
        } else {
          console.error("Failed to save bag:", data.message);
          refused = true;
        }
      } finally {
        pending.current -= 1;
      }
      // Show the bag as saved, so the screen never claims a change the server refused.
      if (refused && pending.current === 0) {
        const data = await api<{ items: CartItem[] }>("/api/cart");
        if (data.success && owner.current === uid && pending.current === 0) setCartItems(data.items);
      }
    });
  };

  const refreshStock = useCallback(() => {
    if (userId === null) return;
    api<{ items: CartItem[] }>("/api/cart").then((data) => {
      if (data.success) setCartItems((prev) => withFreshStock(prev, data.items));
    });
  }, [userId]);

  const loaded = userId !== null && loadedFor === userId;

  const addToCart = (product: Product, quantity = 1, size: string | null = null, mode: "add" | "set" = "add") => {
    if (!loaded) return false;
    setCartItems((prev) => withLine(prev, product, size, quantity, mode));
    send({ productId: product.id, size, quantity, mode });
    return true;
  };

  const setQuantity = (item: Pick<CartItem, "id" | "size">, quantity: number) => {
    if (!loaded) return;
    setCartItems((prev) => prev.map((i) => (sameLine(i, item) ? { ...i, quantity } : i)));
    send({ productId: item.id, size: item.size, quantity, mode: "set" });
  };

  const removeFromCart = (item: Pick<CartItem, "id" | "size">) => {
    if (!loaded) return;
    setCartItems((prev) => prev.filter((i) => !sameLine(i, item)));
    send({ productId: item.id, size: item.size, quantity: 0, mode: "set" });
  };

  const clearCart = () => {
    setCartItems([]);
  };

  return (
    <CartContext.Provider
      value={{
        cartItems,
        loading: authLoading || (loadedFor !== userId && !failed),
        failed,
        retry: () => setAttempt((n) => n + 1),
        canShop: userId !== null,
        addToCart,
        setQuantity,
        removeFromCart,
        clearCart,
        refreshStock,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}
