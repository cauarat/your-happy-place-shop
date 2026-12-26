import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { DURATION, EASE_SOFT, EASE_TRAVEL } from "@/lib/motion";

/**
 * "I'm already a member" → "Welcome back", as one continuous gesture.
 *
 * The onboarding button never disappears: the onboarding dissolves around it
 * (HandoffVeil), the login page arrives underneath it already opaque, and the
 * button itself slides and reshapes into the login page's "Sign in" button
 * (HandoffMorph). The two pages pass the button's position through the
 * router's location state.
 */

export type HandoffRect = { x: number; y: number; w: number; h: number };

export const rectOf = (el: Element): HandoffRect => {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
};

export const prefersReducedMotion = () =>
  typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** How long the onboarding takes to dissolve before the login page takes over, in ms. */
export const VEIL_MS = 380;

// The site ink (--ink, #000433) written out: framer-motion cannot blend a colour
// held in a CSS variable, and would jump straight to the end colour.
const INK = "#000433";
const PAGE = "#FDFDFD"; // the login page's background

const pill = "fixed z-[200] flex items-center justify-center overflow-hidden font-medium tracking-wide pointer-events-none";

/** On the onboarding: blurs and fades everything to the login page's background, except the button. */
export const HandoffVeil = ({ from, label }: { from: HandoffRect; label: string }) =>
  createPortal(
    <>
      <motion.div
        aria-hidden="true"
        className="fixed inset-0 z-[199]"
        style={{ backgroundColor: PAGE }}
        initial={{ opacity: 0, backdropFilter: "blur(0px)" }}
        animate={{ opacity: 1, backdropFilter: "blur(8px)" }}
        transition={{ duration: VEIL_MS / 1000, ease: EASE_SOFT }}
      />
      <div
        aria-hidden="true"
        className={`${pill} rounded-full text-[15px] text-white shadow-xl shadow-black/10`}
        style={{ left: from.x, top: from.y, width: from.w, height: from.h, backgroundColor: INK }}
      >
        {label}
      </div>
    </>,
    document.body,
  );

/**
 * On the login page: the onboarding button, starting where it was, sliding into
 * the "Sign in" button's place and taking on its look. The real button stays
 * hidden underneath until this lands, then takes over with no visible change.
 */
export const HandoffMorph = ({
  from,
  to,
  fromLabel,
  toLabel,
  onDone,
}: {
  from: HandoffRect;
  to: HandoffRect;
  fromLabel: string;
  toLabel: string;
  onDone: () => void;
}) =>
  createPortal(
    <motion.div
      aria-hidden="true"
      className={pill}
      initial={{
        left: from.x,
        top: from.y,
        width: from.w,
        height: from.h,
        borderRadius: from.h / 2,
        backgroundColor: INK,
        boxShadow: "0 20px 25px -5px rgba(0,0,0,0.10)",
      }}
      animate={{
        left: to.x,
        top: to.y,
        width: to.w,
        height: to.h,
        borderRadius: 20,
        backgroundColor: "#f4f4f5", // zinc-100, the disabled "Sign in" button
        boxShadow: "0 0 0 0 rgba(0,0,0,0)",
      }}
      transition={{ duration: 0.82, delay: 0.06, ease: EASE_TRAVEL }}
      onAnimationComplete={onDone}
    >
      <motion.span
        className="absolute inset-0 flex items-center justify-center text-[15px] text-white whitespace-nowrap"
        initial={{ opacity: 1 }}
        animate={{ opacity: 0 }}
        transition={{ duration: 0.24, ease: EASE_SOFT }}
      >
        {fromLabel}
      </motion.span>
      <motion.span
        className="absolute inset-0 flex items-center justify-center text-[16px] text-zinc-400 whitespace-nowrap"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: DURATION.control, delay: 0.4, ease: EASE_SOFT }}
      >
        {toLabel}
      </motion.span>
    </motion.div>,
    document.body,
  );
