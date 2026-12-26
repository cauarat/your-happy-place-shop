"use client";

import * as React from "react";
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { cn } from "@/lib/utils";
import { DURATION, EASE_SOFT, scrollPageTo } from "@/lib/motion";
import { ChevronDown } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";

export type ScrollMorphPhase = "entrance" | "resting";

export interface ScrollMorphIcon {
  id: number;
  icon: React.FC<React.SVGProps<SVGSVGElement>>;
  // Tailwind top/left/right/bottom arbitrary-percentage classes — the scattered
  // resting layout the icons fly into on load, and gather back out of as the
  // reveal content appears.
  className: string;
  // What this icon is. Supplying it makes the icon pressable: tapping it names
  // the piece. Leave it off and the icon stays purely decorative, as it was.
  label?: string;
}

export interface ScrollMorphHeroProps {
  icons: ScrollMorphIcon[];
  // Copy shown centered while icons rest scattered across the screen, before
  // any scrolling.
  introTitle: React.ReactNode;
  introSubtitle?: React.ReactNode;
  scrollHint?: string;
  // Content that fades in, in the same spot, as the user keeps scrolling —
  // this is what used to be a separate "page two". Revealed once the icons
  // have (mostly) landed in their final layout.
  revealLogo?: React.ReactNode;
  revealTitle: React.ReactNode;
  revealSubtitle?: React.ReactNode;
  children?: React.ReactNode;
  bottomRevealContent?: React.ReactNode;
  className?: string;
  // Decorative layer behind the whole scene. Given as a square: the hero sizes
  // it and drives it with the scroll (see the globe choreography below), so
  // whatever is passed only has to fill the box it's handed.
  backdrop?: React.ReactNode;
  // The sticky stage's own background. Pass a transparent one when the page
  // behind is painting the surface itself — an opaque stage would sit on top
  // of it for the whole runway and the page's colour would never show.
  stageClassName?: string;
  // Open straight on the revealed screen, already settled: no entrance flight,
  // no smoothing catching up from the top. For a visitor coming back from the
  // login page, who left from this screen and should find it as they left it.
  startRevealed?: boolean;
}

const lerp = (a: number, b: number, t: number) => a * (1 - t) + b * t;

// --- Entrance choreography ---
// The page holds blank for a beat, then the icons arrive one at a time from
// beyond the edges — each on its own ray out of the container's center, so
// they come from ten different angles rather than one shared direction — and
// settle onto their resting spots. Nothing overlaps at the start, which is
// what keeps it from reading as a burst.
const ENTRANCE_HOLD = 0.25; // blank beat before the first icon moves
const ENTRANCE_STAGGER = 0.08; // gap between consecutive icons
const ENTRANCE_TRAVEL = 0.9; // one icon's flight, from offscreen to settled
// Decisive deceleration, no overshoot: the icons glide to a stop rather than
// bouncing into place.
const ENTRANCE_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
// Then the backdrop (the globe) rises in, starting while the last icons are
// still settling, and only once it is mostly there does the greeting arrive:
// pieces, then the world they come from, then the words.
const BACKDROP_OVERLAP = 0.5; // starts this far (as a share of one flight) into the last icon's flight
const BACKDROP_RISE = 0.9; // the backdrop's own fade-and-rise
const GREETING_AFTER_BACKDROP = 0.55; // the greeting waits this long into the backdrop's rise

// The scattered -> circle -> content-reveal sequence is driven by the page's
// own scroll position, not by a wheel/touch listener of our own. The hero is a
// tall runway with a sticky stage inside it: the stage holds still while the
// runway scrolls past underneath, and every value below is read off that
// progress. Nothing is captured, nothing is thresholded, nothing has to be
// unlocked — scrolling up unwinds exactly what scrolling down built, and
// carrying straight on takes you to whatever the page puts after the hero.
const MORPH_SCROLL = 800; // pixels of scroll the morph itself is spread over
// The icons gather across the whole morph rather than finishing early. Ending
// them sooner left a stretch of runway where scrolling moved the page but
// nothing on screen — invisible on the way down, where it reads as the
// finished screen holding, but on the way back up it is a stall before
// anything happens.
const ICON_MORPH_END = MORPH_SCROLL;
const REVEAL_START = 320; // reveal content starts fading in (overlaps the
const REVEAL_END = 800; // icon morph's tail, so the two read as one motion)
// Extra runway after the morph completes: the stage stays put while this is
// scrolled through. We set this to 0 so the transition to the next section is
// fluid and continuous without any perceived freeze.
const REST_SCROLL = 0;
const SCROLL_RANGE = MORPH_SCROLL + REST_SCROLL;

/**
 * How far into the runway the revealed state is fully in place — the point
 * anything wanting to *send* someone to the revealed hero should scroll to.
 * Exported so callers don't have to guess at the number, and so changing the
 * morph's length moves them with it.
 */
export const SCROLL_MORPH_REVEAL_OFFSET = MORPH_SCROLL;

// Converts a `top-[x%] left-[x%]` (or bottom/right) className into a pixel
// offset from the container's center, i.e. what an absolutely-positioned
// element with those classes would resolve to. Lets us animate an icon onto
// exactly the spot another layout would place it.
function positionToCenterOffset(
  className: string,
  containerW: number,
  containerH: number,
  iconSize: number
) {
  const top = className.match(/top-\[(\d+(?:\.\d+)?)%\]/);
  const bottom = className.match(/bottom-\[(\d+(?:\.\d+)?)%\]/);
  const left = className.match(/left-\[(\d+(?:\.\d+)?)%\]/);
  const right = className.match(/right-\[(\d+(?:\.\d+)?)%\]/);

  const iconLeft = left
    ? (parseFloat(left[1]) / 100) * containerW
    : right
    ? containerW - (parseFloat(right[1]) / 100) * containerW - iconSize
    : containerW / 2 - iconSize / 2;

  const iconTop = top
    ? (parseFloat(top[1]) / 100) * containerH
    : bottom
    ? containerH - (parseFloat(bottom[1]) / 100) * containerH - iconSize
    : containerH / 2 - iconSize / 2;

  return {
    x: iconLeft + iconSize / 2 - containerW / 2,
    y: iconTop + iconSize / 2 - containerH / 2,
  };
}

/**
 * The outer box of a single icon: where on the stage it currently sits.
 *
 * Its position is read straight off the scroll as a motion value — no state,
 * no spring of its own. It used to be a `animate={{ x, y }}` target pushed in
 * by a per-frame re-render, which meant the icon was always chasing a number
 * that had already moved: on the way down the lag hid inside the gathering,
 * but on the way back up it read as the screen stalling and then catching up
 * all at once. Attached directly to the scroll, the icons drift with the page
 * frame for frame, in whichever direction it is going.
 */
const IconPosition = React.forwardRef<
  HTMLDivElement,
  {
    morph: MotionValue<number>;
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
    /** Fraction of the gather this icon sits out before it sets off, 0–0.15. */
    lag: number;
    children: React.ReactNode;
  }
>(function IconPosition({ morph, fromX, fromY, toX, toY, lag, children }, ref) {
  // Its own share of the gather: it waits out `lag`, then covers the rest.
  // Both ends are preserved exactly — every icon is on its scattered spot at 0
  // and on the ring at 1 — so no amount of staggering can leave one stranded.
  // Smoothstepped on top, so an icon eases away and eases in rather than
  // starting and stopping flat: ten of them on slightly different beats read
  // as things drifting rather than a mechanism being cranked.
  const progress = React.useCallback(
    (m: number) => {
      const t = Math.min(Math.max((m - lag) / (1 - lag), 0), 1);
      return t * t * (3 - 2 * t);
    },
    [lag]
  );
  const x = useTransform(morph, (m) => lerp(fromX, toX, progress(m)));
  const y = useTransform(morph, (m) => lerp(fromY, toY, progress(m)));
  return (
    <motion.div ref={ref} style={{ x, y }} className="absolute pointer-events-auto">
      {children}
    </motion.div>
  );
});

export function ScrollMorphHero({
  icons,
  introTitle,
  introSubtitle,
  scrollHint = "SCROLL TO EXPLORE",
  revealLogo,
  revealTitle,
  revealSubtitle,
  children,
  bottomRevealContent,
  className,
  backdrop,
  stageClassName = "bg-background",
  startRevealed = false,
}: ScrollMorphHeroProps) {
  // The runway is the tall element the page scrolls through; the stage is the
  // sticky screen inside it that everything is drawn on.
  const runwayRef = React.useRef<HTMLDivElement>(null);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [phase, setPhase] = React.useState<ScrollMorphPhase>(startRevealed ? "resting" : "entrance");
  // Which icon is currently naming itself. One at a time: tapping a second
  // icon moves the name to it rather than leaving a trail of open labels.
  const [namedIcon, setNamedIcon] = React.useState<number | null>(null);
  const [containerSize, setContainerSize] = React.useState({ width: 0, height: 0 });

  // --- Track container size (so positions stay correct on resize) ---
  // Layout effect, not a plain one: the icons' resting spots are derived from
  // this, so measuring after the first paint would flash every icon stacked at
  // the container's center for a frame before they snapped outwards.
  React.useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerSize({ width: entry.contentRect.width, height: entry.contentRect.height });
      }
    });
    observer.observe(el);
    setContainerSize({ width: el.offsetWidth, height: el.offsetHeight });
    return () => observer.disconnect();
  }, []);

  const isMobile = containerSize.width > 0 && containerSize.width < 768;
  const iconSize = isMobile ? 64 : 80;

  // Someone who asked their OS for less motion gets the same sequence without
  // the flight: the icons simply resolve in place.
  const reduceMotion = useReducedMotion();
  const travelDuration = reduceMotion ? 0.35 : ENTRANCE_TRAVEL;
  const mobile = useIsMobile();

  // --- Entrance choreography (recomputed only when the layout changes) ---
  // Per icon: where it starts (just past the edge it's nearest, along the ray
  // from the center through its resting spot) and when it's released. The
  // release order runs clockwise from 12 o'clock rather than following the
  // array, so the eye is led around the screen instead of jumping about.
  const entrances = React.useMemo(() => {
    const halfW = containerSize.width / 2;
    const halfH = containerSize.height / 2;
    // Icons rest close to the edges, so simply "starting outside" would leave
    // the ones near a corner with almost no distance to cover. A floor on the
    // travel keeps every arrival substantial enough to read as a glide.
    const minTravel = Math.max(containerSize.width, containerSize.height) * 0.22;

    const geometry = icons.map((item) => {
      const rest = positionToCenterOffset(
        item.className,
        containerSize.width,
        containerSize.height,
        iconSize
      );
      const distance = Math.hypot(rest.x, rest.y) || 1;
      const dir = { x: rest.x / distance, y: rest.y / distance };

      // How far along that ray the icon has to sit to be clear of the viewport.
      // Whichever edge the ray crosses first is the one it flies in from.
      const toSideEdge =
        Math.abs(dir.x) > 1e-3 ? (halfW + iconSize - Math.abs(rest.x)) / Math.abs(dir.x) : Infinity;
      const toTopEdge =
        Math.abs(dir.y) > 1e-3 ? (halfH + iconSize - Math.abs(rest.y)) / Math.abs(dir.y) : Infinity;
      const travel = Math.max(Math.min(toSideEdge, toTopEdge) + 40, minTravel);

      return {
        offset: { x: dir.x * travel, y: dir.y * travel },
        // Angle measured clockwise from 12 o'clock.
        clockwise: (Math.atan2(rest.y, rest.x) + Math.PI / 2 + Math.PI * 2) % (Math.PI * 2),
      };
    });

    const delays: number[] = [];
    geometry
      .map((g, index) => ({ index, clockwise: g.clockwise }))
      .sort((a, b) => a.clockwise - b.clockwise)
      .forEach((entry, position) => {
        delays[entry.index] = reduceMotion
          ? position * 0.04
          : ENTRANCE_HOLD + position * ENTRANCE_STAGGER;
      });

    return geometry.map((g, index) => ({
      offset: reduceMotion ? { x: 0, y: 0 } : g.offset,
      delay: delays[index],
    }));
  }, [icons, containerSize.width, containerSize.height, iconSize, reduceMotion]);

  // The flight itself is declarative, per icon (see the map below). This only
  // works out when the backdrop follows the icons in, and waits for both before
  // handing the screen over to the greeting and unlocking the scroll.
  const lastRelease = entrances.reduce((latest, e) => Math.max(latest, e.delay), 0);
  const backdropDelay = lastRelease + travelDuration * BACKDROP_OVERLAP;
  React.useEffect(() => {
    if (!containerSize.width) return;
    const timer = setTimeout(
      () => setPhase("resting"),
      Math.max(lastRelease + travelDuration, backdropDelay + GREETING_AFTER_BACKDROP) * 1000
    );
    return () => clearTimeout(timer);
  }, [lastRelease, backdropDelay, containerSize.width, travelDuration]);

  // --- Page scroll drives everything ---
  // Progress runs 0 -> 1 across the runway: 0 with its top at the top of the
  // viewport, 1 with its bottom at the bottom, which is exactly the stretch
  // the sticky stage is held in place for. Because it's the document's own
  // scroll, momentum, rubber-banding, keyboard paging and the scrollbar all
  // work, and there's nothing to release when the sequence finishes.
  const { scrollYProgress } = useScroll({
    target: runwayRef,
    offset: ["start start", "end end"],
  });
  // A light spring only: enough to round off the discrete steps a mouse wheel
  // produces, not enough to lag behind a finger. Fast and near-critically
  // damped — the previous, softer settings took the better part of a second to
  // catch up, which the eye reads as the screen hesitating before it responds.
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 420,
    damping: 40,
    mass: 0.55,
    restDelta: 0.0005,
  });
  // Someone who asked for less motion gets the raw scroll position: no
  // smoothing to lag behind, nothing easing on its own.
  // On mobile, skip the spring too: touch scrolling has no discrete wheel
  // steps to smooth out, and the spring's per-frame recalculation is a
  // meaningful cost on a phone's GPU compositor.
  // Opening on the revealed screen, the page is scrolled there before the first
  // paint; the spring is put on that spot rather than left to travel to it
  // from the top, which would replay the whole gather in a few frames.
  const settledRef = React.useRef(!startRevealed);
  const settle = React.useCallback(
    (v: number) => {
      if (settledRef.current || v <= 0) return;
      settledRef.current = true;
      smoothProgress.jump(v);
    },
    [smoothProgress]
  );
  useMotionValueEvent(scrollYProgress, "change", settle);
  React.useEffect(() => settle(scrollYProgress.get()), [settle, scrollYProgress]);
  const progress = reduceMotion || mobile ? scrollYProgress : smoothProgress;

  // Everything below is a motion value derived from that one, not React state.
  // Scroll used to be pushed through `setState` on every frame, which meant the
  // whole hero re-rendered as fast as the wheel turned and each icon then
  // sprang toward its new target — two lags stacked on top of each other. Read
  // as motion values, the icons are attached to the scroll position itself:
  // move the page a pixel and they move now, in whichever direction you went.
  const scrolled = useTransform(progress, (p) => p * SCROLL_RANGE);

  // Clicking the scroll hint does exactly what scrolling would: carries the
  // page to the point where the morph has just completed, which is the start
  // of the rest stretch. Same guided scroll the page uses to reach whatever
  // follows the hero, so both gestures land the same way.
  const scrollToMorphEnd = () => {
    const runway = runwayRef.current;
    if (!runway) return;
    scrollPageTo(runway.getBoundingClientRect().top + window.scrollY + SCROLL_RANGE);
  };

  // Two overlapping progress values derived from the same scroll position —
  // the overlap (reveal starts before the morph finishes) is what makes the
  // hand-off read as one continuous motion instead of two separate beats.
  const iconMorph = useTransform(scrolled, [0, ICON_MORPH_END], [0, 1], { clamp: true });

  // Scrolling puts the name away. Once the icons start gathering into the ring
  // they are no longer where they were tapped, and a label travelling with one
  // of them across the screen reads as something that got stuck.
  useMotionValueEvent(iconMorph, "change", (m) => {
    if (m > 0.02) setNamedIcon((current) => (current === null ? current : null));
  });

  // Tapping anywhere else puts it away too. Matching on the icon's own marker
  // rather than doing this in the button's handler keeps the two out of each
  // other's way — a bare document listener would clear the name on pointerdown
  // and the button's click would then immediately re-open it, so tapping an
  // open icon could never close it.
  React.useEffect(() => {
    if (namedIcon === null) return;
    const dismiss = (e: PointerEvent) => {
      if ((e.target as Element | null)?.closest("[data-morph-icon]")) return;
      setNamedIcon(null);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [namedIcon]);
  const revealProgress = useTransform(scrolled, [REVEAL_START, REVEAL_END], [0, 1], {
    clamp: true,
  });

  // Two thresholds the layout genuinely has to know about, as state rather than
  // motion values — but they flip once each, not once per frame, so they cost
  // two renders across the whole sequence instead of one per scroll event.
  const [morphUnderway, setMorphUnderway] = React.useState(false);
  useMotionValueEvent(iconMorph, "change", (m) => setMorphUnderway(m >= 0.4));
  const [revealed, setRevealed] = React.useState(false);
  useMotionValueEvent(revealProgress, "change", (r) => setRevealed(r > 0.5));

  // The ring the icons gather into as the user scrolls, and the room it leaves
  // in its middle for the revealed content.
  const minDimension = Math.min(containerSize.width || 1, containerSize.height || 1);
  const circleRadius = Math.min(minDimension * 0.32, 300);
  // On a phone the ring is narrower than the CTA it would encircle, so the
  // buttons drop just below it rather than colliding with the icons.
  const tightRing = 2 * circleRadius - iconSize < 320;

  // --- The backdrop's choreography ---
  // At rest its center sits on the bottom edge of the stage, so only its top
  // half is in view: a horizon under the scattered icons, as wide as the
  // screen. The same scroll that gathers the icons lifts it to the middle of
  // the stage and shrinks it to the opening the ring closes around — the second
  // half of it arrives as the ring does, and the two land as one movement.

  // Tangent to the inner edge of the icons on the ring: they orbit it, and at
  // rest it is the thing they are scattered around.
  const backdropRingSize = Math.max(2 * circleRadius - iconSize, 0);
  const backdropRestSize = Math.max(
    Math.min(
      containerSize.width * 0.92,
      // Height matters as much as width: on a short laptop window a dome sized
      // off the width alone rises far enough to reach the greeting.
      containerSize.height * 0.85,
      1024
    ),
    // Never smaller than where it's headed, so the scale below only ever shrinks.
    backdropRingSize
  );
  // Rendered at its largest and scaled *down*, never up, so it stays crisp —
  // a canvas backdrop is rasterised once at the size of the box it's given.
  const backdropScale = useTransform(iconMorph, (m) =>
    backdropRestSize > 0 ? lerp(1, backdropRingSize / backdropRestSize, m) : 1
  );
  const backdropCenterY = useTransform(iconMorph, (m) =>
    lerp(
      // A touch above the very edge, so a phone's bottom browser chrome doesn't
      // eat the horizon.
      containerSize.height - 24,
      containerSize.height / 2,
      m
    )
  );
  // Recedes a little as it comes fully into view, so the reveal content that
  // lands on top of it stays the thing you read.
  const backdropOpacity = useTransform(iconMorph, (m) => lerp(1, 0.8, m));

  // The intro copy's three staggered fades, all off the same gather.
  const introTitleOpacity = useTransform(iconMorph, (m) => Math.max(1 - m * 1.8, 0));
  const introSubtitleOpacity = useTransform(iconMorph, (m) => Math.max(1 - m * 2.4, 0));
  const introHintOpacity = useTransform(iconMorph, (m) => Math.max(1 - m * 3.2, 0) * 0.5);
  const revealY = useTransform(revealProgress, (r) => (1 - r) * 16);

  return (
    // Runway: pure scroll distance, nothing drawn on it. Its height is what
    // decides how much scrolling the sequence is spread across.
    <div
      ref={runwayRef}
      className={cn("relative w-full", className)}
      style={{ height: `calc(100vh + ${SCROLL_RANGE}px)` }}
    >
      {/* Stage: held against the top of the viewport for the length of the
          runway, so the sequence plays out in a screen that appears still
          while the page scrolls underneath it. */}
      <div
        ref={containerRef}
        className={cn("sticky top-0 h-screen w-full overflow-hidden", stageClassName)}
      >
        {/* Backdrop — first in the stage, so everything else paints over it.
            Held back until the container has been measured, for the same reason
            the icons are: its whole position is derived from that size.
            Deliberately inert to pointer events — the canvas it usually holds
            would otherwise claim the touch that is meant to scroll the page. */}
        {backdrop && containerSize.width > 0 && (
          <motion.div
            className="absolute inset-0 z-0 pointer-events-none"
            aria-hidden="true"
            // Its own entrance, after the icons (see BACKDROP_*). A wrapper, so
            // the scroll-driven scale and opacity below stay untouched.
            initial={
              startRevealed ? false : reduceMotion ? { opacity: 0 } : { opacity: 0, y: 36, filter: "blur(6px)" }
            }
            animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ delay: backdropDelay, duration: BACKDROP_RISE, ease: ENTRANCE_EASE }}
          >
            <motion.div
              className="absolute left-1/2"
              style={{
                width: backdropRestSize,
                height: backdropRestSize,
                top: backdropCenterY,
                x: "-50%",
                y: "-50%",
                scale: backdropScale,
                opacity: backdropOpacity,
              }}
            >
              {backdrop}
            </motion.div>
          </motion.div>
        )}

        {/* Intro copy — visible while the icons rest scattered, fades as scrolling begins */}
        <div className="absolute inset-0 z-0 flex flex-col items-center justify-center text-center px-6 pointer-events-none">
          {/* Two jobs, one per element rather than fought over on one: the outer
              box carries the entrance (it arrives once, when the icons land),
              the inner one carries the scroll fade (a motion value, so it never
              re-renders). Nesting multiplies the two opacities for free. */}
          {/* Each starts hidden (initial), or it would paint at full strength on
              the first frame and only then fade out to wait for its turn. */}
          <motion.div
            initial={{ opacity: 0, y: 12, filter: "blur(8px)" }}
            animate={
              phase === "resting"
                ? { opacity: 1, y: 0, filter: "blur(0px)" }
                : { opacity: 0, y: 12, filter: "blur(8px)" }
            }
            transition={{ duration: DURATION.content, ease: EASE_SOFT }}
          >
            <motion.h1
              style={{ opacity: introTitleOpacity }}
              className="text-3xl md:text-5xl font-semibold tracking-tight text-foreground"
            >
              {introTitle}
            </motion.h1>
          </motion.div>
          {introSubtitle && (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={phase === "resting" ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.96 }}
              transition={{ duration: DURATION.content, delay: 0.12, ease: EASE_SOFT }}
              className="mt-5 max-w-sm text-sm md:text-base text-muted-foreground"
            >
              <motion.div
                style={{
                  opacity: introSubtitleOpacity,
                  pointerEvents: phase === "resting" && !morphUnderway ? "auto" : "none",
                }}
              >
                {introSubtitle}
              </motion.div>
            </motion.div>
          )}
          <motion.div
            initial={{ opacity: 0 }}
            animate={phase === "resting" ? { opacity: 1 } : { opacity: 0 }}
            transition={{ duration: DURATION.content, delay: 0.24, ease: EASE_SOFT }}
            className="mt-8"
          >
            <motion.div
              // Live only while it's actually legible; once the morph is under
              // way this is an invisible box sitting over the revealed content.
              style={{
                opacity: introHintOpacity,
                pointerEvents: phase === "resting" && !morphUnderway ? "auto" : "none",
              }}
            >
              <button
                type="button"
                onClick={scrollToMorphEnd}
                className="flex flex-col items-center gap-2 group"
              >
                <span className="text-xs font-bold tracking-[0.2em] text-muted-foreground uppercase transition-colors group-hover:text-foreground">
                  {scrollHint}
                </span>
                <motion.span
                  animate={{ y: [0, 4, 0] }}
                  transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
                  className="text-muted-foreground opacity-70 group-hover:opacity-100 transition-opacity"
                >
                  <ChevronDown className="w-4 h-4" />
                </motion.span>
              </button>
            </motion.div>
          </motion.div>
        </div>

        {/* Reveal content — fades in, in the same spot, as the ring closes.
            Stays pointer-events-none at the wrapper level (it's a full-screen
            inset-0 box with an explicit z-index, so an "auto" here would sit
            above and swallow hover/clicks over the icons anywhere on screen);
            only the actual interactive piece (children, e.g. the language
            dropdown) opts back into pointer events. */}
        <motion.div
          style={{ opacity: revealProgress, y: revealY }}
          className="absolute inset-0 z-10 flex flex-col items-center justify-center text-center px-6 pointer-events-none"
        >
          {revealLogo && <div className="mb-6">{revealLogo}</div>}
          <div className="text-xl md:text-2xl font-semibold tracking-tight text-foreground">
            {revealTitle}
          </div>
          {revealSubtitle && (
            <p className="mt-4 max-w-sm text-sm md:text-base text-muted-foreground">{revealSubtitle}</p>
          )}
          {children && (
            <div
              className={
                tightRing
                  ? "absolute left-0 right-0 flex justify-center px-6"
                  : "mt-4"
              }
              style={{
                pointerEvents: revealed ? "auto" : "none",
                // Anchored by its top edge just past the ring's lowest icon, so
                // the CTA clears the circle whatever height it happens to be.
                ...(tightRing
                  ? { top: `calc(50% + ${Math.round(circleRadius + iconSize / 2 + 28)}px)` }
                  : {}),
              }}
            >
              {children}
            </div>
          )}

          {bottomRevealContent && (
            <div
              className="absolute bottom-8 left-0 right-0 flex justify-center px-6"
              style={{ pointerEvents: revealed ? "auto" : "none" }}
            >
              {bottomRevealContent}
            </div>
          )}
        </motion.div>

        {/* Icons — purely decorative, must not intercept clicks meant for the
            intro/reveal content sitting in the gap between them */}
        <div className="relative flex items-center justify-center w-full h-full pointer-events-none">
          {/* Held back until the container has been measured — an icon mounted
              against a 0x0 container would compute its entrance from the wrong
              geometry and fly in from the center. */}
          {containerSize.width > 0 && icons.map((item, i) => {
            // Where this icon rests before any scrolling: its scattered spot,
            // spread across the whole screen.
            const scatteredPos = positionToCenterOffset(
              item.className,
              containerSize.width,
              containerSize.height,
              iconSize
            );
            // ...and where it ends up once the user has scrolled: a slot on the
            // ring that closes around the revealed content.
            const ringAngle = (i / icons.length) * Math.PI * 2;
            const circlePos = {
              x: Math.cos(ringAngle) * circleRadius,
              y: Math.sin(ringAngle) * circleRadius,
            };

            const entrance = entrances[i];
            const isNamed = namedIcon === item.id;
            // Below the middle of the screen, the name goes above the tile.
            const namesAbove = scatteredPos.y > 0;

            return (
              // Outer box: the scattered/ring position, bound to the scroll.
              // The entrance is a separate offset on the div below, which keeps
              // the flight in and the later scroll morph from fighting over the
              // same transform.
              // Middle div: the one-time flight in from offscreen.
              // Inner div: idle "alive" float + hover response.
              <IconPosition
                key={item.id}
                morph={iconMorph}
                fromX={scatteredPos.x}
                fromY={scatteredPos.y}
                toX={circlePos.x}
                toY={circlePos.y}
                lag={((i * 0.37) % 1) * 0.12}
              >
                <motion.div
                  initial={startRevealed ? false : {
                    x: entrance.offset.x,
                    y: entrance.offset.y,
                    scale: 0.88,
                    rotate: i % 2 === 0 ? -4 : 4,
                    opacity: 0,
                  }}
                  animate={{ x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 }}
                  transition={{
                    default: {
                      delay: entrance.delay,
                      duration: travelDuration,
                      ease: ENTRANCE_EASE,
                    },
                    // Fades in over the first stretch of the flight, so an icon is
                    // already visible while travelling rather than materialising
                    // at the end of it.
                    opacity: {
                      delay: entrance.delay,
                      duration: travelDuration * 0.45,
                      ease: "easeOut",
                    },
                  }}
                >
                  {(() => {
                    const tile = (
                      <motion.div
                        animate={
                          phase === "resting" && !mobile
                            ? { y: [0, -7, 0], rotate: [0, i % 2 === 0 ? 2 : -2, 0] }
                            : { y: 0, rotate: 0 }
                        }
                        transition={
                          phase === "resting" && !mobile
                            ? {
                                duration: 3.2 + (i % 4) * 0.4,
                                repeat: Infinity,
                                ease: "easeInOut",
                                delay: i * 0.18,
                              }
                            : { duration: 0.3 }
                        }
                        whileHover={{
                          scale: 1.14,
                          y: -10,
                          rotate: 0,
                          transition: { type: "spring", stiffness: 300, damping: 14 },
                        }}
                        // Pressing it settles rather than bounces: the name is
                        // what the tap is for, so the tile itself stays quiet.
                        whileTap={item.label ? { scale: 1.04 } : undefined}
                        className={cn(
                          "flex items-center justify-center w-16 h-16 md:w-20 md:h-20 p-3 rounded-3xl shadow-xl border border-border/10 cursor-pointer",
                          mobile ? "bg-card" : "bg-card/80 backdrop-blur-md"
                        )}
                      >
                        <item.icon className="w-8 h-8 md:w-10 md:h-10 text-foreground" />
                      </motion.div>
                    );

                    // Without a label there is nothing to press for, so the
                    // icon stays a plain decorative tile — no button, nothing
                    // for a screen reader or the keyboard to stop on.
                    if (!item.label) return tile;

                    return (
                      <button
                        type="button"
                        data-morph-icon
                        aria-pressed={isNamed}
                        aria-label={item.label}
                        onClick={() =>
                          setNamedIcon((current) => (current === item.id ? null : item.id))
                        }
                        onMouseEnter={() => setNamedIcon(item.id)}
                        onMouseLeave={() => setNamedIcon((current) => (current === item.id ? null : current))}
                        className="block rounded-3xl outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-4 focus-visible:ring-offset-background"
                      >
                        {tile}
                      </button>
                    );
                  })()}
                </motion.div>

                {/* The name. Anchored to the outer, un-floating box so it holds
                    still while the tile bobs and grows under the cursor, and
                    placed on whichever side has the room: icons resting in the
                    lower half of the screen name themselves above, so the label
                    never drops off the bottom edge or lands on the globe. */}
                <AnimatePresence>
                  {isNamed && item.label && (
                    <motion.span
                      key="icon-label"
                      aria-hidden
                      // The horizontal centring is carried in the animated
                      // transform rather than a `-translate-x-1/2` class:
                      // Framer writes the whole `transform` property itself, so
                      // a Tailwind translate on the same element is overwritten
                      // the moment the label animates, and the name drifts off
                      // to the right of its icon.
                      initial={{ opacity: 0, x: "-50%", y: reduceMotion ? 0 : namesAbove ? 6 : -6, scale: 0.96 }}
                      animate={{ opacity: 1, x: "-50%", y: 0, scale: 1 }}
                      exit={{ opacity: 0, x: "-50%", y: reduceMotion ? 0 : namesAbove ? 4 : -4, scale: 0.98 }}
                      transition={{ duration: DURATION.control, ease: EASE_SOFT }}
                      className={cn(
                        "pointer-events-none absolute left-1/2 z-10 whitespace-nowrap",
                        "rounded-full bg-foreground px-3 py-1.5 shadow-lg",
                        "text-[10px] font-semibold uppercase tracking-[0.14em] text-background",
                        namesAbove ? "bottom-full mb-2.5" : "top-full mt-2.5"
                      )}
                    >
                      {item.label}
                    </motion.span>
                  )}
                </AnimatePresence>
              </IconPosition>
            );
          })}
        </div>
      </div>
    </div>
  );
}
