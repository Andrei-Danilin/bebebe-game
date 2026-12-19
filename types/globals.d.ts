// SPEC-025 AC 9: types for `npm run typecheck` only (tsc --noEmit --checkJs; nothing here ships or runs).
// The page's own globals: the debug object and the flags the tests set before the game starts (docs/architecture/debug-bb.md
// "window.__bb"), the inline script's boot hooks, and the vendor-prefixed browser APIs the client feature-tests.
interface Window {
  __bb: any;
  __bbReady?: boolean;
  __bbBoot?: any;
  __bbSeed?: number;
  __bbOnlineUrl?: string;   // SPEC-013: tests name the address of the wrangler they started (net.js serverChoice)
  __bbForceSig?: string;   // SPEC-060: tests name the level signature one client computes (online/play.js), to be the client whose core disagrees
  __bbProbeMs?: number;   // SPEC-040: the tests give the start probe's answer (ms per frame)
  __bbRetryIdleS?: number;  // SPEC-075: the tests hold the start probe's retry back (seconds of the home screen it waits for)
  __bbProbeMs2?: number;  // SPEC-075 AC 13: the tests give the retry's answer (falls back to __bbProbeMs)
  __bbQuality?: string;   // SPEC-040: the tests pin a quality tier (high / medium / low / auto)
  __bbStrictRng?: boolean;
  __bbNoIntro?: boolean;
  __bbNoTutorial?: boolean;
  __bbNoTips?: boolean;
  __bbSaveBackend?: any;
  webkitAudioContext?: typeof AudioContext;
}
interface Navigator {
  standalone?: boolean;
  connection?: EventTarget & { type?: string };   // Network Information API (Android WebView; SPEC-082)
}
interface Document {
  webkitFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => Promise<void> | void;
}
interface HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}
interface Performance {
  memory?: { usedJSHeapSize: number; totalJSHeapSize: number; jsHeapSizeLimit: number };   // Chrome only (__bb.perf)
}
