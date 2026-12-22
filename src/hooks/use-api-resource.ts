import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/auth/session";
import { resourceView, type ResourceResult } from "./resource-view";
export type ResourceLoader<T> = (path: string, signal: AbortSignal) => Promise<T>;

export function useApiResource<T>(path: string | null, refreshToken?: number, loader?: ResourceLoader<T>) {
  const [result, setResult] = useState<ResourceResult<T> | null>(null);
  const [revision, setRevision] = useState(0);
  const active = useRef<AbortController | null>(null);
  const refreshQueued = useRef(false);
  const reload = useCallback(() => {
    // Coalesce polling/manual refreshes without aborting a slow response.
    if (active.current) refreshQueued.current = true;
    else setRevision((v) => v + 1);
  }, []);
  useEffect(() => {
    if (path === null) {
      setResult(null);
      return;
    }
    const requestPath = path;
    const key = { path: requestPath, revision, refreshToken, loader };
    const controller = new AbortController();
    active.current = controller;
    refreshQueued.current = false;
    async function load() {
      setResult(previous => ({ ...key, data: previous?.path === requestPath ? previous.data : null, error: "", settled: false }));
      try {
        const data = loader ? await loader(requestPath, controller.signal) : await api.request<T>(requestPath, { signal: controller.signal });
        if (!controller.signal.aborted) setResult({ ...key, data, error: "", settled: true });
      } catch (e) {
        if (!controller.signal.aborted)
          setResult(previous => ({ ...key, data: previous?.path === requestPath ? previous.data : null,
            error: e instanceof Error ? e.message : "Unable to load data.", settled: true }));
      } finally {
        if (!controller.signal.aborted && active.current === controller) {
          active.current = null;
          if (refreshQueued.current) {
            refreshQueued.current = false;
            setRevision((v) => v + 1);
          }
        }
      }
    }
    void load();
    return () => {
      controller.abort();
      if (active.current === controller) active.current = null;
    };
  }, [path, revision, refreshToken, loader]);
  return {
    ...resourceView(path, revision, refreshToken, loader, result),
    reload,
  };
}
