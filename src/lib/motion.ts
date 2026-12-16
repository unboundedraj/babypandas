/**
 * One switch for all motion on the site: the <html data-reduce-motion>
 * attribute. It is set from the player's choice in Settings ("on", "off",
 * or "auto" = follow the device's prefers-reduced-motion). Defaults to "on".
 */
export type MotionPreference = "auto" | "on" | "off";

export const MOTION_ATTR = "data-reduce-motion";
export const MOTION_STORAGE_KEY = "babypandas:motion";
export const REDUCE_QUERY = "(prefers-reduced-motion: reduce)";

export function shouldReduceMotion(pref: MotionPreference, deviceReduces: boolean): boolean {
  return pref === "off" || (pref === "auto" && deviceReduces);
}

/** Runs before first paint (in <head>) so nothing animates that shouldn't. */
export const motionBootScript = `(function(){try{var p=JSON.parse(localStorage.getItem(${JSON.stringify(MOTION_STORAGE_KEY)})||'"on"');var r=p==="off"||(p==="auto"&&window.matchMedia(${JSON.stringify(REDUCE_QUERY)}).matches);if(r)document.documentElement.setAttribute(${JSON.stringify(MOTION_ATTR)},"")}catch(e){}})();`;

/** Current state, for code that runs outside React (e.g. confetti). */
export function motionReducedNow(): boolean {
  return typeof document !== "undefined" && document.documentElement.hasAttribute(MOTION_ATTR);
}
