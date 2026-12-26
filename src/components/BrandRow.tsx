import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import ProductCard from "@/components/ProductCard";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  type CarouselApi,
} from "@/components/ui/carousel";
import { useLanguage } from "@/contexts/LanguageContext";
import type { Product } from "@/data/products";
import { softLanding } from "@/lib/softLanding";
import { cn } from "@/lib/utils";

/**
 * How an arrow press carries the row. Embla's own defaults leave at full speed
 * and brake; this pair is critically damped, so the row eases in as well as
 * out and never overshoots.
 */
const GLIDE_FRICTION = 0.84;
const GLIDE_DURATION = 110;

/** Below this share of the track the position line's thumb is just a speck. */
const MIN_THUMB = 0.1;

const HINT_PX = 64;
const HINT_EASE = "cubic-bezier(.45,0,.2,1)";

/** Brands whose row has already nudged this visit. Outlives the component, so
    switching category and back doesn't replay it. */
const hintedBrands = new Set<string>();

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Pieces on screen at once: 2 on a phone, 4 from md up. */
const piecesInView = (api: NonNullable<CarouselApi>) =>
  Math.max(1, Math.round(api.rootNode().clientWidth / (api.slideNodes()[0]?.offsetWidth || Infinity)));

const translateX = (el: HTMLElement) => new DOMMatrix(getComputedStyle(el).transform).m41;

interface BrandRowProps {
  brand: string;
  products: Product[];
  /** Index of the first card within the page, for image priority. */
  startIndex: number;
  /** The designer rail is pinned over the left gutter: keep the arrow clear of it. */
  besideRail: boolean;
}

/** One brand's pieces, side by side, with arrows whenever some are off screen. */
const BrandRow = ({ brand, products, startIndex, besideRail }: BrandRowProps) => {
  const { t } = useLanguage();
  const [api, setApi] = useState<CarouselApi>();
  const [plugins] = useState(() => [softLanding()]);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);
  const thumbRef = useRef<HTMLSpanElement>(null);
  const scrollable = canPrev || canNext;

  useEffect(() => {
    if (!api) return;
    const sync = () => {
      setCanPrev(api.canScrollPrev());
      setCanNext(api.canScrollNext());
    };
    sync();
    api.on("select", sync).on("reInit", sync);
    return () => {
      api.off("select", sync).off("reInit", sync);
    };
  }, [api]);

  // The position line follows the row frame by frame, so it is written straight
  // to the DOM rather than through state.
  useEffect(() => {
    if (!api || !scrollable) return;
    const place = () => {
      const thumb = thumbRef.current;
      if (!thumb) return;
      const share = Math.min(1, Math.max(MIN_THUMB, piecesInView(api) / api.slideNodes().length));
      const progress = Math.min(1, Math.max(0, api.scrollProgress()));
      thumb.style.width = `${share * 100}%`;
      thumb.style.transform = `translateX(${(progress * (1 - share) * 100) / share}%)`;
    };
    place();
    api.on("scroll", place).on("reInit", place);
    return () => {
      api.off("scroll", place).off("reInit", place);
    };
  }, [api, scrollable]);

  // When the row is first seen: fetch the next pieces, so they glide in already
  // drawn, and nudge the row once to show that it moves.
  useEffect(() => {
    if (!api || !scrollable) return;
    const root = api.rootNode();
    const track = api.containerNode();
    let hint: Animation | undefined;

    const warm = () => {
      const from = api.selectedScrollSnap();
      api
        .slideNodes()
        .slice(from, from + piecesInView(api) * 2)
        .forEach((slide) => slide.querySelector("img")?.setAttribute("loading", "eager"));
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        warm();
        api.on("select", warm);
        if (hintedBrands.has(brand) || api.canScrollPrev() || reducedMotion()) return;
        hintedBrands.add(brand);
        hint = track.animate(
          [
            { transform: "translateX(0)", easing: HINT_EASE },
            { transform: `translateX(-${HINT_PX}px)`, offset: 0.45, easing: HINT_EASE },
            { transform: "translateX(0)" },
          ],
          { duration: 1700, delay: 500, composite: "add" }
        );
      },
      { threshold: 0.6 }
    );
    observer.observe(root);

    // Touching the row ends the nudge from wherever it had got to, without a jump.
    const endHint = () => {
      if (!hint || hint.playState === "finished") return;
      const nudged = translateX(track);
      hint.cancel();
      hint = undefined;
      const offset = nudged - translateX(track);
      if (!offset) return;
      track.animate(
        [{ transform: `translateX(${offset}px)` }, { transform: "translateX(0)" }],
        { duration: 240, easing: "ease-out", composite: "add" }
      );
    };
    const row = root.parentElement;
    row?.addEventListener("pointerdown", endHint);
    row?.addEventListener("keydown", endHint);

    return () => {
      observer.disconnect();
      hint?.cancel();
      api.off("select", warm);
      row?.removeEventListener("pointerdown", endHint);
      row?.removeEventListener("keydown", endHint);
    };
  }, [api, scrollable, brand]);

  const move = useCallback(
    (direction: 1 | -1) => {
      if (!api) return;
      const last = api.scrollSnapList().length - 1;
      const target = api.selectedScrollSnap() + direction * piecesInView(api);
      const jump = reducedMotion();
      api.scrollTo(Math.min(last, Math.max(0, target)), jump);
      // Set after scrollTo, which resets both. A drag resets them again, so
      // picking the row up mid-glide responds at once.
      if (!jump) {
        api.internalEngine().scrollBody.useFriction(GLIDE_FRICTION).useDuration(GLIDE_DURATION);
      }
    },
    [api]
  );

  const arrow = (direction: 1 | -1) => {
    const enabled = direction === 1 ? canNext : canPrev;
    const Icon = direction === 1 ? ChevronRight : ChevronLeft;
    return (
      <button
        type="button"
        onClick={() => enabled && move(direction)}
        aria-label={t(direction === 1 ? "row_next" : "row_prev")}
        // Not `disabled`: that would drop keyboard focus on reaching either end.
        aria-disabled={!enabled}
        tabIndex={enabled ? 0 : -1}
        className={cn(
          "group/arrow absolute z-10 flex h-24 w-12 -translate-y-1/2 items-center justify-center text-black",
          "transition-opacity duration-500 ease-[cubic-bezier(.16,1,.3,1)] motion-reduce:transition-none",
          // Level with the middle of the photo rather than of photo plus text:
          // half a 4/5 tile, two across on a phone and four from md.
          "top-[calc((100cqw-4px)*0.3125)] sm:top-[calc((100cqw-8px)*0.3125)]",
          "md:top-[calc((100cqw-24px)*0.15625)] lg:top-[calc((100cqw-48px)*0.15625)]",
          direction === 1 ? "-right-2.5 sm:-right-4" : "-left-2.5 sm:-left-4",
          direction === -1 && besideRail && "md:left-8 lg:left-12",
          !enabled && "pointer-events-none opacity-0"
        )}
      >
        <span
          className={cn(
            "relative block transition-transform duration-500 ease-[cubic-bezier(.16,1,.3,1)] motion-reduce:transition-none",
            direction === 1 ? "group-hover/arrow:translate-x-[3px]" : "group-hover/arrow:-translate-x-[3px]"
          )}
        >
          {/* A white line beneath the ink one. It vanishes into the page's white
              and only shows where the arrow crosses a dark photo, which would
              otherwise swallow it. */}
          <Icon size={28} strokeWidth={2.5} aria-hidden="true" className="absolute inset-0 text-white blur-[0.5px]" />
          <Icon
            size={28}
            strokeWidth={1}
            aria-hidden="true"
            className={cn(
              "relative opacity-[.55] transition-opacity duration-300 motion-reduce:transition-none",
              "group-hover/arrow:opacity-100 group-focus-visible/arrow:opacity-100 group-active/arrow:opacity-100"
            )}
          />
        </span>
      </button>
    );
  };

  return (
    <Carousel
      opts={{ align: "start", dragFree: true }}
      plugins={plugins}
      setApi={setApi}
      aria-label={brand}
      onKeyDownCapture={(event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        move(event.key === "ArrowRight" ? 1 : -1);
      }}
      className="w-full [container-type:inline-size]"
    >
      {/* The viewport reaches through the page gutter, so pieces leave at the
          edge of the screen instead of being cut off just short of it. */}
      <CarouselContent
        viewportClassName="-mx-2.5 px-2.5 sm:-mx-4 sm:px-4"
        className="-ml-1 sm:-ml-2 lg:-ml-4"
      >
        {products.map((product, i) => (
          <CarouselItem key={product.id} className="pl-1 sm:pl-2 lg:pl-4 basis-1/2 md:basis-1/4">
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              // Capped: in a long row, the arrows can reach the later pieces
              // before an uncapped stagger would have revealed them.
              transition={{ duration: 0.35, delay: Math.min(i, 8) * 0.04 }}
              className="h-full"
            >
              <ProductCard product={product} index={startIndex + i} isFeatured={false} />
            </motion.div>
          </CarouselItem>
        ))}
      </CarouselContent>

      {arrow(-1)}
      {arrow(1)}

      {scrollable && (
        <div aria-hidden="true" className="mx-auto mt-[18px] h-0.5 w-[120px] overflow-hidden rounded-full bg-black/10">
          <span ref={thumbRef} className="block h-full rounded-full bg-black" />
        </div>
      )}
    </Carousel>
  );
};

export default BrandRow;
