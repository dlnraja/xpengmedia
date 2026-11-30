// Screen profiles used for layout / input testing only: the in-app simulator
// and the Playwright projects. They change the viewport, pixel ratio and touch
// support of a test browser; they never change the user agent sent to
// third-party services.
//
// Car display sizes are approximate public figures and are meant for
// layout checks, not as exact hardware specs.

/** width / height are physical pixels; CSS size = physical / dpr. */
export interface DeviceProfile {
  id: string;
  label: string;
  width: number;
  height: number;
  dpr: number;
  touch: boolean;
}

export const DEVICE_PROFILES: DeviceProfile[] = [
  { id: 'xpeng-2k', label: 'XPENG centre display 2.5K (approx.)', width: 2560, height: 1440, dpr: 1.5, touch: true },
  { id: 'xpeng-fhd', label: 'XPENG centre display 1080p (approx.)', width: 1920, height: 1080, dpr: 1.5, touch: true },
  { id: 'car-720p', label: 'Generic car display 720p', width: 1280, height: 720, dpr: 1, touch: true },
  { id: 'tesla-m3', label: 'Tesla Model 3/Y 15" (approx.)', width: 1920, height: 1200, dpr: 1, touch: true },
  { id: 'tesla-ms', label: 'Tesla Model S/X 17" (approx.)', width: 2200, height: 1300, dpr: 1, touch: true },
  { id: 'aaos-portrait', label: 'Android Automotive portrait 11" (approx.)', width: 1152, height: 1536, dpr: 1.5, touch: true },
  { id: 'aaos-wide', label: 'Android Automotive wide 1920x720', width: 1920, height: 720, dpr: 1, touch: true },
  { id: 'phone', label: 'Phone (passenger)', width: 1080, height: 2400, dpr: 2.625, touch: true },
];

export const cssSize = (p: DeviceProfile) => ({ width: Math.round(p.width / p.dpr), height: Math.round(p.height / p.dpr) });
