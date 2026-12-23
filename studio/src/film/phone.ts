/**
 * The phone's measurements, in the app's own CSS pixels. The recorder opens
 * the app in a page this size, and the film draws the phone round it, so the
 * recording is shown whole and never stretched.
 */
export const PHONE = {
  page: { width: 390, height: 748 },
  /** Recorded pixels to one of the app's. */
  scale: 2,
  /** Above the page: the strip with the camera in it, and the address. */
  status: 34,
  address: 58,
  bezel: 11,
  corner: 54,
} as const;
