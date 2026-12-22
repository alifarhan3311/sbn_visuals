interface NetworkInformation { saveData?: boolean; effectiveType?: string }

/** True on data saver or 2G/3G: autoplay video is replaced with a poster and a tap to play. */
export const isSlowConnection = (): boolean => {
  const c = (navigator as Navigator & { connection?: NetworkInformation }).connection
  return Boolean(c?.saveData || ['slow-2g', '2g', '3g'].includes(c?.effectiveType ?? ''))
}
