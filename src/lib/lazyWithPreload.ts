import { createElement, lazy, type ComponentType } from "react";

/**
 * React.lazy, plus a way to fetch the page's code ahead of time.
 *
 * A plain lazy() page suspends on its first render even when its code is
 * already downloaded, so a route change always passes through the Suspense
 * fallback: an empty frame between the page that left and the one arriving.
 * Once `preload()` has finished, this renders the page directly instead, so a
 * hand-off animation can run straight from one page into the next.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyWithPreload<T extends ComponentType<any>>(factory: () => Promise<{ default: T }>) {
  let loaded: T | undefined;
  let pending: Promise<T> | undefined;
  const preload = () =>
    (pending ??= factory().then(
      (m) => (loaded = m.default),
      (err) => {
        pending = undefined; // a failed download can be tried again
        throw err;
      },
    ));
  const Lazy = lazy(() => preload().then((c) => ({ default: c })));
  const Page = (props: React.ComponentProps<T>) => createElement(loaded ?? Lazy, props);
  return Object.assign(Page, { preload });
}
