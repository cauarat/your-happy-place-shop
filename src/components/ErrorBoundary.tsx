import { Component, type ErrorInfo, type ReactNode } from "react";
import { useLanguage } from "@/contexts/LanguageContext";

/**
 * Stops one failing screen from leaving the whole site white.
 *
 * Without a boundary, React unmounts everything when a render throws, and what
 * is left is an empty page with no way back. The commonest cause here is a
 * deploy: every page is its own chunk, and a tab opened before Lovable
 * published a new version asks for a chunk file that no longer exists. That is
 * fixed by loading the page again, so this does it once, by itself; anything
 * else gets a message and a button instead of a blank screen.
 */

const RELOAD_KEY = "villaoro_chunk_reload_at";

const isChunkLoadError = (error: Error) =>
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError|Loading chunk \d+ failed/i.test(
    `${error?.name} ${error?.message}`,
  );

/** Reload at most once a minute, so a chunk that is really gone can't loop. */
const reloadOnce = (): boolean => {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
    if (Date.now() - last < 60_000) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    // Storage blocked: reloading anyway is still better than a white page.
  }
  window.location.reload();
  return true;
};

const Fallback = () => {
  const { t } = useLanguage();
  return (
    <div className="min-h-screen flex items-center justify-center bg-white p-6 text-black">
      <div className="max-w-sm text-center space-y-4">
        <h1 className="text-xl font-semibold">{t("error_title")}</h1>
        <p className="text-[15px] text-zinc-500 leading-relaxed">{t("error_body")}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="h-12 px-8 rounded-full bg-black text-white text-[15px] font-medium"
        >
          {t("error_reload")}
        </button>
      </div>
    </div>
  );
};

export default class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Screen failed to render", error, info.componentStack);
    if (isChunkLoadError(error)) reloadOnce();
  }

  render() {
    if (this.state.error) return <Fallback />;
    return this.props.children;
  }
}
