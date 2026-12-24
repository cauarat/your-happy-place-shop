import type useEmblaCarousel from "embla-carousel-react";
import type { UseEmblaCarouselType } from "embla-carousel-react";

type Plugin = NonNullable<Parameters<typeof useEmblaCarousel>[1]>[number];
type Api = NonNullable<UseEmblaCarouselType[1]>;

/** Embla advances its animation in fixed steps of this many seconds. */
const STEP = 1 / 60;
/** Embla's own default friction. */
const BASE_FRICTION = 0.68;

/** The furthest a finger can pull the strip past either end, in pixels. */
const ROOM = 44;
/** How much of the finger's travel the strip follows at first, past the end. */
const PULL = 0.55;
/** The furthest a throw may carry past the end, however hard it was. */
const PEAK = 30;
/** Settling speeds, per second: the gentlest braking, and the return from a pull. */
const SLOWEST = 3.4;
const RETURN = 14;

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/**
 * Embla plugin: the carousel brakes into its first and last piece instead of
 * hitting the end and being yanked back.
 *
 * Embla aims a throw at wherever its momentum would take it, even far past the
 * last slide, and only corrects once the strip is already out there. This brakes
 * over exactly the distance that is left. Away from the ends, dragging and
 * gliding keep Embla's own formula.
 *
 * It reaches into `internalEngine()`, so re-check it when upgrading Embla.
 */
export function softLanding(): Plugin {
  let cleanUp = () => {};

  const init = (api: Api) => {
    const {
      limit,
      target,
      location,
      previousLocation,
      offsetLocation,
      scrollBody,
      scrollBounds,
      dragHandler,
    } = api.internalEngine();

    const edgeOf = (n: number) => limit.constrain(n);

    // Finger travel past the edge → what is drawn, and the way back.
    const resist = (n: number) => {
      const edge = edgeOf(n);
      const over = n - edge;
      return edge + Math.sign(over) * ROOM * (1 - 1 / ((Math.abs(over) * PULL) / ROOM + 1));
    };
    const unresist = (n: number) => {
      const edge = edgeOf(n);
      const over = n - edge;
      const drawn = Math.min(Math.abs(over), ROOM * 0.95);
      return edge + Math.sign(over) * (ROOM / PULL) * (drawn / (ROOM - drawn));
    };

    let velocity = 0; // pixels per step
    let friction = BASE_FRICTION;
    let rate = 0; // how fast it is landing; 0 while it is not

    const { useFriction: setFriction, useBaseFriction: resetFriction } = scrollBody;
    scrollBody.useFriction = (n) => {
      friction = n;
      return setFriction(n);
    };
    scrollBody.useBaseFriction = () => {
      friction = BASE_FRICTION;
      return resetFriction();
    };
    scrollBody.velocity = () => velocity;
    scrollBody.direction = () => Math.sign(velocity);

    /** Embla's own motion. */
    const glide = (to: number) => {
      velocity = (velocity + (to - location.get()) / scrollBody.duration()) * friction;
      location.add(velocity);
    };

    /** Critically damped: keeps the speed it arrives with, and never oscillates. */
    const land = (edge: number) => {
      const distance = location.get() - edge;
      const speed = velocity / STEP;
      const c = speed + rate * distance;
      const decay = Math.exp(-rate * STEP);
      const nextDistance = (distance + c * STEP) * decay;
      const nextSpeed = (speed - rate * c * STEP) * decay;

      if (Math.abs(nextDistance) < 0.05 && Math.abs(nextSpeed) < 3) {
        location.set(edge);
        velocity = 0;
        rate = 0;
      } else {
        location.set(edge + nextDistance);
        velocity = nextSpeed * STEP;
      }
    };

    scrollBody.seek = () => {
      previousLocation.set(location);
      const held = dragHandler.pointerDown();

      if (!scrollBody.duration()) {
        velocity = 0;
        rate = 0;
        location.set(held ? resist(target.get()) : target.get());
        return scrollBody;
      }
      if (held) {
        rate = 0;
        glide(resist(target.get()));
        return scrollBody;
      }

      const edge = edgeOf(target.get());
      if (!rate) {
        if (target.get() === edge) {
          glide(edge);
          return scrollBody;
        }
        // Let go with the momentum aimed past the end: start braking now.
        const speed = Math.abs(velocity) / STEP;
        const firmest = Math.max(RETURN, speed / (Math.E * PEAK));
        const alreadyPast = (location.get() - edge) * Math.sign(target.get() - edge) >= 0;
        rate = alreadyPast
          ? firmest
          : clamp(speed / Math.max(1, Math.abs(location.get() - edge)), SLOWEST, firmest);
        target.set(edge);
      }
      land(edge);
      return scrollBody;
    };

    scrollBody.settled = () => !rate && Math.abs(target.get() - offsetLocation.get()) < 0.01;

    // The ends are handled above, so Embla's own correction stays out of it.
    scrollBounds.constrain = () => {};
    scrollBounds.shouldConstrain = () => false;

    // Catching the strip mid-landing must not make it jump under the finger.
    const onPointerDown = () => {
      rate = 0;
      target.set(unresist(location.get()));
    };
    // Going to another piece (arrow keys, API) takes over from a landing.
    const onSelect = () => {
      if (!dragHandler.pointerDown()) rate = 0;
    };
    api.on("pointerDown", onPointerDown).on("select", onSelect);
    cleanUp = () => {
      api.off("pointerDown", onPointerDown).off("select", onSelect);
    };
  };

  return { name: "softLanding", options: {}, init, destroy: () => cleanUp() };
}
