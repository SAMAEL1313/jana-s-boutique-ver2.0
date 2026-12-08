import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useAuth } from "@/context/AuthContext";
import { sameLine, withFreshStock, withLine } from "@/lib/cart";
import { api } from "@/lib/fetcher";
import type { CartItem, Product } from "@/types";

// Carts used to live in localStorage under this key; they're now saved on the account.
const LEGACY_STORAGE_KEY = "cart";
const SAVE_DELAY_MS = 300;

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
  // Set by local edits so loading a bag from the server doesn't save it straight back.
  const dirty = useRef(false);
  // Saves run one after another, so an older bag can never reach the server after a newer one.
  const saving = useRef<Promise<void>>(Promise.resolve());
  // Whose bag this tab holds now; a save queued for someone else is dropped.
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
    dirty.current = false;
    setCartItems([]);
    setLoadedFor(null);
    setFailed(false);
    owner.current = userId;
    if (userId === null) return;

    let cancelled = false;
    // After any save still running, so the bag we load includes it.
    saving.current.then(() => api<{ items: CartItem[] }>("/api/cart")).then((data) => {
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

  // Save edits to the account shortly after they happen.
  useEffect(() => {
    if (!dirty.current || userId === null || loadedFor !== userId) return;
    const timer = setTimeout(() => {
      dirty.current = false;
      const items = cartItems
        .filter((i) => i.quantity > 0)
        .map((i) => ({ productId: i.id, quantity: i.quantity, size: i.size }));
      saving.current = saving.current.then(async () => {
        if (owner.current !== userId) return;
        const data = await api<{ items: CartItem[] }>("/api/cart", { method: "PUT", body: { items } });
        if (!data.success) console.error("Failed to save bag:", data.message);
        else setCartItems((prev) => withFreshStock(prev, data.items));
      });
    }, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [cartItems, userId, loadedFor]);

  const refreshStock = useCallback(() => {
    if (userId === null) return;
    api<{ items: CartItem[] }>("/api/cart").then((data) => {
      if (data.success) setCartItems((prev) => withFreshStock(prev, data.items));
    });
  }, [userId]);

  const edit = (update: (prev: CartItem[]) => CartItem[]) => {
    if (userId === null || loadedFor !== userId) return false;
    dirty.current = true;
    setCartItems(update);
    return true;
  };

  const addToCart = (product: Product, quantity = 1, size: string | null = null, mode: "add" | "set" = "add") =>
    edit((prev) => withLine(prev, product, size, quantity, mode));

  const setQuantity = (item: Pick<CartItem, "id" | "size">, quantity: number) => {
    edit((prev) => prev.map((i) => (sameLine(i, item) ? { ...i, quantity } : i)));
  };

  const removeFromCart = (item: Pick<CartItem, "id" | "size">) => {
    edit((prev) => prev.filter((i) => !sameLine(i, item)));
  };

  const clearCart = () => {
    edit(() => []);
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
