import {
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigationType, type Location } from "react-router-dom";
import { motion } from "framer-motion";
import { DURATION, EASE_SOFT } from "@/lib/motion";
import { useLanguage } from "@/contexts/LanguageContext";

/**
 * "I'm already a member" ↔ "Welcome back", as one continuous gesture each way.
 *
 * For about a second both pages are on screen at once. The login page sits on
 * top in a fixed layer: going in, its background fades and blurs in over the
 * onboarding; coming back, it fades and blurs away, uncovering the onboarding
 * already at the member screen. Meanwhile one button travels between the two
 * and changes look on the way ("Já sou um membro" ↔ "Entrar"), starting the
 * instant it is tapped. The real buttons on both pages stay hidden while it
 * travels and take over where it lands.
 *
 * PageSlots renders the routes. A route change between the two pages keeps the
 * outgoing page mounted, in place, in a second slot until the hand-off ends;
 * any other route change swaps pages as before. After the way in, the
 * onboarding is not unmounted but parked, hidden under the login page: the way
 * back then has nothing to build (building that page takes long enough to
 * freeze the screen for a moment) and finds it exactly where it was left.
 */

export type HandoffRect = { x: number; y: number; w: number; h: number };
type Phase = "idle" | "toLogin" | "toOnboarding";
type SlotKey = "a" | "b";

export const rectOf = (el: Element): HandoffRect => {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
};

export const prefersReducedMotion = () =>
  typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** The button's flight, in seconds. */
const TRAVEL = 0.72;
/**
 * Its curve: off at once, then a long soft landing. An ease-in-out (the site's
 * EASE_TRAVEL) spends its first tenth of a second barely moving, which reads
 * as the tap not having registered: exactly the pause this replaces.
 */
const FLIGHT_EASE = [0.32, 0.72, 0, 1] as const;
/** How long the outgoing page stays after the button lands, while the real button fades in under it. */
const SETTLE_MS = 400;

type HandoffValue = {
  phase: Phase;
  /** The button has landed: the real one at the destination may show. */
  landed: boolean;
  registerMemberCta: (el: HTMLElement | null) => void;
  registerLoginCta: (el: HTMLElement | null) => void;
};

const HandoffContext = createContext<HandoffValue>({
  phase: "idle",
  landed: true,
  registerMemberCta: () => {},
  registerLoginCta: () => {},
});

/** Whether the page this is read from is the one leaving. */
const SlotContext = createContext<{ leaving: boolean }>({ leaving: false });

export const useHandoff = () => {
  const value = useContext(HandoffContext);
  const { leaving } = useContext(SlotContext);
  return { ...value, leaving };
};

type SlotsState = {
  a: Location | null;
  b: Location | null;
  active: SlotKey;
  phase: Phase;
  from: HandoffRect | null;
  run: number;
  /** The slot holding the onboarding, parked under the login page. */
  parked: SlotKey | null;
};

const other = (k: SlotKey): SlotKey => (k === "a" ? "b" : "a");
const withSlot = (s: SlotsState, key: SlotKey, loc: Location | null): SlotsState =>
  key === "a" ? { ...s, a: loc } : { ...s, b: loc };

/** On screen, so a flight from it reads as the button the visitor just saw. */
const visible = (r: HandoffRect) =>
  r.w > 0 && r.y + r.h > 0 && r.y < window.innerHeight && r.x + r.w > 0 && r.x < window.innerWidth;

export function PageSlots({ render, fallback }: { render: (location: Location) => ReactNode; fallback: ReactNode }) {
  const location = useLocation();
  const navigationType = useNavigationType();
  const memberCta = useRef<HTMLElement | null>(null);
  const loginCta = useRef<HTMLElement | null>(null);
  const [state, setState] = useState<SlotsState>({ a: location, b: null, active: "a", phase: "idle", from: null, run: 0, parked: null });
  const [to, setTo] = useState<HandoffRect | null>(null);
  const [landed, setLanded] = useState(true);

  // A new location, handled during render so the frame that shows it already
  // has both pages in place (React re-renders this component straight away).
  const current = state[state.active];
  if (current && current.key !== location.key) {
    const handoffState = (location.state ?? {}) as { handoff?: boolean; handback?: boolean };
    let phase: Phase = "idle";
    if (!prefersReducedMotion()) {
      if (current.pathname === "/onboarding" && location.pathname === "/login" && handoffState.handoff) phase = "toLogin";
      else if (
        current.pathname === "/login" &&
        location.pathname === "/onboarding" &&
        (handoffState.handback || navigationType === "POP")
      )
        phase = "toOnboarding";
    }
    const fromEl = phase === "toLogin" ? memberCta.current : phase === "toOnboarding" ? loginCta.current : null;
    const from = fromEl ? rectOf(fromEl) : null;
    if (phase !== "idle" && from && visible(from)) {
      // Back to a parked onboarding: it is brought back, not built again.
      const next = phase === "toOnboarding" && state.parked ? state.parked : other(state.active);
      setState({ ...withSlot(state, next, location), active: next, phase, from, run: state.run + 1, parked: null });
      setTo(null);
      setLanded(false);
    } else {
      setState({
        ...withSlot({ ...state, a: null, b: null }, state.active, location),
        phase: "idle",
        from: null,
        parked: null,
      });
      setLanded(true);
    }
  }

  // Where the button lands: measured from the frame after the destination
  // first paints, and again every frame until it lands, so a page still
  // settling into place (a freshly built onboarding scrolling itself to the
  // member screen) is followed rather than missed.
  useLayoutEffect(() => {
    if (state.phase === "idle" || landed) return;
    let frame = 0;
    let last: HandoffRect | null = null;
    const measure = () => {
      const el = state.phase === "toLogin" ? loginCta.current : memberCta.current;
      if (!el) {
        setLanded(true);
        return;
      }
      const r = rectOf(el);
      if (!last || Math.abs(r.x - last.x) + Math.abs(r.y - last.y) + Math.abs(r.w - last.w) + Math.abs(r.h - last.h) > 1) {
        last = r;
        setTo(r);
      }
      frame = requestAnimationFrame(measure);
    };
    frame = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.run, landed]);

  // Once it has landed and the real button has faded in underneath, the
  // outgoing page goes: the onboarding into its parking spot, anything else
  // away.
  useEffect(() => {
    if (state.phase === "idle" || !landed) return;
    const id = setTimeout(() => {
      setState((s) => {
        if (s.run !== state.run) return s;
        const out = other(s.active);
        if (s.phase === "toLogin") return { ...s, phase: "idle", from: null, parked: out };
        return { ...withSlot(s, out, null), phase: "idle", from: null };
      });
    }, SETTLE_MS);
    return () => clearTimeout(id);
  }, [landed, state.phase, state.run]);

  // While the onboarding is parked the window keeps its scroll position, on
  // the member screen: the login page above it scrolls inside its own layer.
  useLayoutEffect(() => {
    if (!state.parked) return;
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = before;
    };
  }, [state.parked]);

  const registerMemberCta = useCallback((el: HTMLElement | null) => {
    memberCta.current = el;
  }, []);
  const registerLoginCta = useCallback((el: HTMLElement | null) => {
    loginCta.current = el;
  }, []);
  const value = useMemo(
    () => ({ phase: state.phase, landed, registerMemberCta, registerLoginCta }),
    [state.phase, landed, registerMemberCta, registerLoginCta],
  );

  const both = !!(state.a && state.b);
  const slot = (key: SlotKey) => {
    const loc = state[key];
    if (!loc) return null;
    // While both pages are up, the login page is the one in the fixed layer on
    // top, whichever way the hand-off runs: it is a single screen, while the
    // onboarding is a long page with a sticky hero that would break if lifted
    // out of the document's scroll.
    const overlay = both && loc.pathname === "/login";
    const leaving = both && key !== state.active;
    const parked = key === state.parked;
    return (
      <div
        key={key}
        className={overlay ? "fixed inset-0 z-[60] overflow-y-auto overscroll-contain" : undefined}
        // Parked, it stays painted under the opaque login page rather than
        // hidden: un-hiding a page this size means painting all of it again,
        // and that frame would be a stall at the very start of the way back.
        style={leaving ? { pointerEvents: "none" } : undefined}
        aria-hidden={parked || undefined}
        // Parked: out of reach of the keyboard and screen readers too.
        {...(parked ? { inert: "" } : {})}
      >
        <SlotContext.Provider value={{ leaving }}>
          <Suspense fallback={overlay ? null : fallback}>{render(loc)}</Suspense>
        </SlotContext.Provider>
      </div>
    );
  };

  return (
    <HandoffContext.Provider value={value}>
      {slot("a")}
      {slot("b")}
      {state.phase !== "idle" && state.from && (
        <TravellingCta
          key={state.run}
          direction={state.phase}
          from={state.from}
          to={to}
          onLanded={() => setLanded(true)}
          hideAfterLanding={landed}
        />
      )}
    </HandoffContext.Provider>
  );
}

// The two looks the button moves between. The site ink (--ink, #000433) is
// written out: framer-motion cannot blend a colour held in a CSS variable.
const MEMBER_LOOK = { backgroundColor: "#000433", boxShadow: "0 20px 25px -5px rgba(0,0,0,0.10)" };
const LOGIN_LOOK = { backgroundColor: "#f4f4f5", boxShadow: "0 0 0 0 rgba(0,0,0,0)" }; // zinc-100: the "Entrar" button before anything is typed

function TravellingCta({
  direction,
  from,
  to,
  onLanded,
  hideAfterLanding,
}: {
  direction: Exclude<Phase, "idle">;
  from: HandoffRect;
  to: HandoffRect | null;
  onLanded: () => void;
  hideAfterLanding: boolean;
}) {
  const toLogin = direction === "toLogin";
  const start = toLogin ? { ...MEMBER_LOOK, borderRadius: from.h / 2 } : { ...LOGIN_LOOK, borderRadius: 20 };
  const end = to && (toLogin ? { ...LOGIN_LOOK, borderRadius: 20 } : { ...MEMBER_LOOK, borderRadius: to.h / 2 });
  const { t } = useLanguage();
  const memberLabel = t("onboarding_already_member");
  const loginLabel = t("login_cta");
  const fadeOut = { duration: 0.2, ease: EASE_SOFT };
  const fadeIn = { duration: DURATION.control, delay: toLogin ? 0.26 : 0.3, ease: EASE_SOFT };

  // Kept on screen a moment after landing, over the real button fading in.
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (!hideAfterLanding) return;
    const id = setTimeout(() => setGone(true), SETTLE_MS);
    return () => clearTimeout(id);
  }, [hideAfterLanding]);
  if (gone) return null;

  return createPortal(
    <motion.div
      aria-hidden="true"
      className="fixed z-[200] overflow-hidden pointer-events-none font-medium tracking-wide"
      initial={{ left: from.x, top: from.y, width: from.w, height: from.h, ...start }}
      animate={to && end ? { left: to.x, top: to.y, width: to.w, height: to.h, ...end } : undefined}
      transition={{ duration: TRAVEL, ease: FLIGHT_EASE }}
      onAnimationComplete={() => to && onLanded()}
    >
      <motion.span
        className="absolute inset-0 flex items-center justify-center whitespace-nowrap text-[15px] text-white"
        initial={{ opacity: toLogin ? 1 : 0 }}
        animate={{ opacity: toLogin ? 0 : 1 }}
        transition={toLogin ? fadeOut : fadeIn}
      >
        {memberLabel}
      </motion.span>
      <motion.span
        className="absolute inset-0 flex items-center justify-center whitespace-nowrap text-[16px] text-zinc-400"
        initial={{ opacity: toLogin ? 0 : 1 }}
        animate={{ opacity: toLogin ? 1 : 0 }}
        transition={toLogin ? fadeIn : fadeOut}
      >
        {loginLabel}
      </motion.span>
    </motion.div>,
    document.body,
  );
}
