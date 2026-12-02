/**
 * Reads a live computed Signal Desk CSS custom property from documentElement.
 * Ensures Canvas and SVG visualizers react immediately to research-light / research-dark
 * theme toggles without any hardcoded hex colors in TypeScript/TSX.
 */
export function readSdToken(name: string): string {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return 'currentColor';
  }
  const value = window
    .getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return value || 'currentColor';
}
