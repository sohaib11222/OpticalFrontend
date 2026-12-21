/* eslint-disable react-refresh/only-export-components -- Shared context module exports its provider and hook; edits use a full reload. */
import {
  useRef,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  ApiError,
  createApi,
  type ApiEnvelope,
  type SessionUser,
} from "../../../contracts/session";
export const api = createApi("shop");
interface State {
  user: SessionUser | null;
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
  accept: (user: SessionUser) => void;
  logout: () => Promise<void>;
  completeOperatorSwitch: (user: SessionUser) => void;
}
const Context = createContext<State | null>(null);
const handoffKey = "optical:operator-handoff";
const sourceTab = globalThis.crypto.randomUUID?.() ?? String(Math.random());
const landing = () => new URL(import.meta.env.BASE_URL, window.location.origin).toString();
function tellOtherTabs() {
  try {
    const channel = new BroadcastChannel(handoffKey);
    channel.postMessage(sourceTab);
    channel.close();
  } catch { /* Browser storage event remains available. */ }
  try { localStorage.setItem(handoffKey, String(Date.now())); } catch { /* Focus refresh remains available. */ }
}
export function SessionProvider({ children }: { children: ReactNode }) {
  const generation = useRef(0);
  const current = useRef<SessionUser | null>(null);
  const retiring = useRef(false);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const replaceWorkspace = useCallback(() => {
    if (retiring.current) return;
    retiring.current = true;
    generation.current++;
    api.retireOperator();
    setUser(null);
    setLoading(true);
    document.documentElement.style.visibility = "hidden";
    window.location.replace(landing());
  }, []);
  const refresh = useCallback(async () => {
    if (retiring.current) return;
    const version = ++generation.current;
    try {
      const result = await api.auth<ApiEnvelope<SessionUser>>("/me");
      if (version !== generation.current) return;
      const previous = current.current;
      if (previous && (previous.id !== result.data.id || previous.shop?.id !== result.data.shop?.id
        || (previous.operator_context ?? null) !== (result.data.operator_context ?? null))) {
        replaceWorkspace();
        return;
      }
      current.current = result.data;
      api.bindOperator(result.data.operator_context ?? null);
      setUser(result.data);
      setError("");
    } catch (e) {
      if (version !== generation.current) return;
      if (e instanceof ApiError && [401, 403].includes(e.status)) {
        current.current = null;
        api.bindOperator(null);
        setUser(null);
      }
      setError(
        e instanceof ApiError && [401, 403].includes(e.status)
          ? ""
          : "Cannot connect to the server. Please retry.",
      );
    } finally {
      if (version === generation.current) setLoading(false);
    }
  }, [replaceWorkspace]);
  useEffect(() => {
    void refresh();
    const clear = () => {
      void refresh();
    };
    const focus = () => {
      void refresh();
    };
    window.addEventListener("optical:unauthenticated", clear);
    const storage = (event: StorageEvent) => { if (event.key === handoffKey) replaceWorkspace(); };
    const pageshow = (event: PageTransitionEvent) => { if (event.persisted) replaceWorkspace(); };
    let channel: BroadcastChannel | undefined;
    try {
      channel = new BroadcastChannel(handoffKey);
      channel.addEventListener("message", (event) => {
        if (event.data !== sourceTab) replaceWorkspace();
      });
    } catch { /* Storage and focus cover older clients. */ }
    window.addEventListener("focus", focus);
    window.addEventListener("storage", storage);
    window.addEventListener("pageshow", pageshow);
    window.addEventListener("optical:operator-context-expired", replaceWorkspace);
    return () => {
      window.removeEventListener("optical:unauthenticated", clear);
      window.removeEventListener("focus", focus);
      window.removeEventListener("storage", storage);
      window.removeEventListener("pageshow", pageshow);
      window.removeEventListener("optical:operator-context-expired", replaceWorkspace);
      channel?.close();
    };
  }, [refresh, replaceWorkspace]);
  const logout = async () => {
    await api.auth("/logout", {});
    generation.current++;
    current.current = null;
    api.bindOperator(null);
    setUser(null);
    tellOtherTabs();
  };
  return (
    <Context.Provider
      value={{
        user,
        loading,
        error,
        refresh,
        accept: (next) => {
          generation.current++;
          if (current.current && (current.current.operator_context ?? null) !== (next.operator_context ?? null)) tellOtherTabs();
          current.current = next;
          api.bindOperator(next.operator_context ?? null);
          setUser(next);
          setLoading(false);
          setError("");
        },
        completeOperatorSwitch: () => {
          tellOtherTabs();
          replaceWorkspace();
        },
        logout,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useSession() {
  const value = useContext(Context);
  if (!value) throw new Error("SessionProvider required");
  return value;
}
