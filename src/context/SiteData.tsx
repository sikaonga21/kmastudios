import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Category, SiteData } from "../../shared/types";
import { api } from "../lib/api";

interface SiteState {
  data: SiteData | null;
  error: string | null;
  reload: () => Promise<void>;
}

const SiteContext = createContext<SiteState | null>(null);

export function SiteDataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<SiteData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setData(await api.site());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the site.");
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const value = useMemo(() => ({ data, error, reload }), [data, error, reload]);
  return <SiteContext.Provider value={value}>{children}</SiteContext.Provider>;
}

export function useSiteState(): SiteState {
  const ctx = useContext(SiteContext);
  if (!ctx) throw new Error("useSiteState must be used inside SiteDataProvider");
  return ctx;
}

/** For pages rendered inside PublicLayout, which waits until the data has loaded. */
export function useSite(): SiteData & { categoryById: Map<string, Category> } {
  const { data } = useSiteState();
  const categories = data?.categories;
  const categoryById = useMemo(() => new Map((categories ?? []).map((c) => [c.id, c])), [categories]);
  if (!data) throw new Error("Site data is not loaded yet");
  return { ...data, categoryById };
}
