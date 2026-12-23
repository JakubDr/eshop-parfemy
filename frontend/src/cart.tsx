/**
 * CartProvider – sdileny stav kosiku napric aplikaci (badge v hlavicce,
 * stranka kosiku, checkout). Vsechna data vzdy pochazi ze backendu; frontend
 * nic nepocita "za" backend, jen zobrazuje odpovědi.
 *
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useRef,
  type ReactNode,
} from "react";
import { addToCart, fetchCart, removeFromCart, setCartQuantity } from "./api";
import { useAuth } from "./auth";
import type { Cart } from "./types";

const EMPTY_CART: Cart = { polozky: [], pocet_polozek: 0, celkem_cena: 0, celkem_s_dopravou: {} };

interface CartValue {
  cart: Cart;
  loading: boolean;
  busy: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  addItem: (parfemId: number, pocet: number) => Promise<void>;
  setQty: (parfemId: number, pocet: number) => Promise<void>;
  removeItem: (parfemId: number) => Promise<void>;
  /** Po uspešném checkoutu – kosik je treba už prazdny i na backendu. */
  clear: () => void;
}

const CartContext = createContext<CartValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { status, user } = useAuth();
  const verze = useRef(0);
  const [cart, setCart] = useState<Cart>(EMPTY_CART);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const id = ++verze.current;
    setCart(EMPTY_CART);
    if (status === "loading") return;
    setLoading(true);
    try {
      const data = await fetchCart();
      if (id !== verze.current) return;
      setCart(data);
      setError(null);
    } catch (e) {
      if (id !== verze.current) return;
      setError(e instanceof Error ? e.message : "Načtení košíku se nepovedlo.");
    } finally {
      if (id === verze.current) setLoading(false);
    }
  }, [status, user?.uzivatel_id]);

  // kdyz se prihlasi/odhlasi nebo zmeni uzivatel, stahnout aktualni kosik
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const wrapped = useCallback(
    async (fn: () => Promise<Cart | void>) => {
      const id = ++verze.current;
      setLoading(false);
      setBusy(true);
      setError(null);
      try {
        const res = await fn();
        // DELETE vrací 204 bez těla → musíme kosik stáhnout znovu z backendu.
        if (id !== verze.current) return;
        if (res) setCart(res);
        else await refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Operace s košíkem se nezdařila.");
        throw e;
      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );

  const addItem = useCallback(
    (parfemId: number, pocet: number) => wrapped(() => addToCart(parfemId, pocet)),
    [wrapped],
  );
  const setQty = useCallback(
    (parfemId: number, pocet: number) => wrapped(() => setCartQuantity(parfemId, pocet)),
    [wrapped],
  );
  const removeItem = useCallback(
    (parfemId: number) => wrapped(() => removeFromCart(parfemId)),
    [wrapped],
  );
  const clear = useCallback(() => setCart(EMPTY_CART), []);

  const value = useMemo<CartValue>(
    () => ({ cart, loading, busy, error, refresh, addItem, setQty, removeItem, clear }),
    [cart, loading, busy, error, refresh, addItem, setQty, removeItem, clear],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart musi byt pouzit uvnitr CartProvider");
  return ctx;
}
