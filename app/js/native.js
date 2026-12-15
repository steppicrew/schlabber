// The Android app (Capacitor) runs the same files as the web app. Capacitor injects
// window.Capacitor before any script runs; in a browser it is absent and everything here is a no-op.
// No bundler and no @capacitor/core in the page: the native bridge itself lists every native plugin
// (npm ones and the app's own) under window.Capacitor.Plugins, each method returning a promise.

const cap = window.Capacitor;

/** True inside the Android app, false in any browser. */
export const isNative = () => !!cap?.isNativePlatform?.();

/** A native plugin's JS proxy, or null in the browser. */
export const plugin = (name) => (isNative() ? cap.Plugins?.[name] ?? null : null);
