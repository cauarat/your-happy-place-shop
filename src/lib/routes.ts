import { lazyWithPreload } from "./lazyWithPreload";

/**
 * Pages another page hands off to with an animation. Their code is fetched
 * while the visitor is still on the page before, so the hand-off never waits
 * on the network and never shows an empty frame.
 */
export const LoginPage = lazyWithPreload(() => import("../pages/Login.tsx"));
export const OnboardingPage = lazyWithPreload(() => import("../pages/Onboarding.tsx"));
