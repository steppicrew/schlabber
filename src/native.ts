// The Android app (Capacitor) runs the same build as the web app. Capacitor injects window.Capacitor
// before any script runs; in a browser it is absent and everything here is a no-op. @capacitor/core
// is not bundled into the page: the native bridge itself lists every native plugin (npm ones and the
// app's own) under window.Capacitor.Plugins, each method returning a promise.

interface CapacitorBridge {
  isNativePlatform?: () => boolean;
  Plugins?: Record<string, unknown>;
}
declare global {
  interface Window { Capacitor?: CapacitorBridge }
}

const cap = typeof window === 'undefined' ? undefined : window.Capacitor;

/** True inside the Android app, false in any browser. */
export const isNative = (): boolean => !!cap?.isNativePlatform?.();

/** A native plugin's JS proxy, or null in the browser. T describes the methods the page uses. */
export const plugin = <T>(name: string): T | null => (isNative() ? ((cap?.Plugins?.[name] as T | undefined) ?? null) : null);

/** A plugin event subscription (Capacitor's addListener result). */
export interface Listener { remove: () => Promise<void> }
