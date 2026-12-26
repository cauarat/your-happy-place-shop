import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

/**
 * Who may run the admin portal.
 *
 * The account comes from Supabase Auth, the same sign-in the shop already uses.
 * Note what this file can and cannot do: it decides what the browser *shows*.
 * It is not what keeps anyone out — a determined visitor can edit their own
 * JavaScript. The real boundaries are server-side, in the `r2-upload-url`
 * function and in row-level security on the tables, and this only spares an
 * ordinary shopper a screen they have no business seeing.
 *
 * An account is an admin when any of these holds:
 *
 * 1. `app_metadata.role` is "admin". Only the Supabase dashboard or the service
 *    role can set app_metadata, so a shopper cannot grant it to themselves. This
 *    is the same claim the row-level security policies check.
 * 2. Its address hashes to one of ADMIN_EMAIL_HASHES below. The shop is built
 *    and published by Lovable, where VITE_ variables cannot be set, so the owner
 *    has to be named in the code itself; a SHA-256 hash names them without
 *    printing their address into the public bundle.
 * 3. Its address is in VITE_ADMIN_EMAILS, for builds that can set it.
 */

/** SHA-256 of the lower-cased address of each shop owner. */
const ADMIN_EMAIL_HASHES = new Set([
  "fa32f97c897c79bce14563ab8ec76111b58c40a4acddeea2d0415cb760ddd98d",
]);

const ENV_ADMIN_EMAILS = (import.meta.env.VITE_ADMIN_EMAILS as string | undefined ?? "")
  .split(",")
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);

export const sha256Hex = async (text: string): Promise<string> => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
};

export const isAdminUser = async (user: User | null | undefined): Promise<boolean> => {
  if (!user) return false;
  if (user.app_metadata?.role === "admin") return true;
  const email = user.email?.trim().toLowerCase();
  if (!email) return false;
  if (ENV_ADMIN_EMAILS.includes(email)) return true;
  return ADMIN_EMAIL_HASHES.has(await sha256Hex(email));
};

/** `null` while the check runs, then whether `user` may see the admin portal. */
export const useIsAdmin = (user: User | null | undefined): boolean | null => {
  const [result, setResult] = useState<{ id: string | undefined; admin: boolean } | null>(null);
  useEffect(() => {
    let live = true;
    isAdminUser(user).then((admin) => {
      if (live) setResult({ id: user?.id, admin });
    });
    return () => {
      live = false;
    };
  }, [user]);
  // A result computed for a previous account never answers for the current one.
  return result && result.id === user?.id ? result.admin : null;
};

export const signInAdmin = async (email: string, password: string) => {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { ok: false as const, message: error.message };
  if (!(await isAdminUser(data.user))) {
    // Signed in as a real person, just not one who runs the shop. Drop the
    // session again so an ordinary account is never left holding an admin tab.
    await supabase.auth.signOut();
    return { ok: false as const, message: "This account does not have admin access." };
  }
  return { ok: true as const };
};

export const signOutAdmin = () => supabase.auth.signOut();
