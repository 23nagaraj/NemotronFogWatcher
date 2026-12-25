// The areas we watch, as boxes in longitude/latitude, and the map frame we ask the satellite for.
// Boxes are deliberately simple; they follow where the NCM's fog alerts usually name places.
export const FRAME = { west: 51.0, east: 56.6, south: 22.4, north: 26.4, pxPerDeg: 200 };
FRAME.width = Math.round((FRAME.east - FRAME.west) * FRAME.pxPerDeg);   // 1120
FRAME.height = Math.round((FRAME.north - FRAME.south) * FRAME.pxPerDeg); // 800

export const REGIONS = [
  { id: "abudhabi", name: "Abu Dhabi city", box: [54.25, 24.25, 54.75, 24.60] },
  { id: "corridor", name: "Abu Dhabi–Dubai road (E11)", box: [54.75, 24.55, 55.15, 24.95] },
  { id: "dubai", name: "Dubai", box: [55.10, 24.85, 55.55, 25.32] },
  { id: "north", name: "Sharjah & northern emirates", box: [55.35, 25.25, 56.05, 25.85] },
  { id: "alain_road", name: "Abu Dhabi–Al Ain road (E22)", box: [54.75, 24.15, 55.45, 24.40] },
  { id: "alain", name: "Al Ain", box: [55.45, 23.95, 55.95, 24.40] },
  { id: "dhafra", name: "Al Dhafra (west)", box: [52.20, 23.20, 54.00, 24.20] },
];
export const findRegion = id => REGIONS.find(r => r.id === id);

// lon/lat box -> pixel rectangle in the frame image
export function pixelBox([w, s, e, n]) {
  const x0 = Math.max(0, Math.round((w - FRAME.west) * FRAME.pxPerDeg));
  const x1 = Math.min(FRAME.width, Math.round((e - FRAME.west) * FRAME.pxPerDeg));
  const y0 = Math.max(0, Math.round((FRAME.north - n) * FRAME.pxPerDeg));
  const y1 = Math.min(FRAME.height, Math.round((FRAME.north - s) * FRAME.pxPerDeg));
  return { x0, y0, x1, y1 };
}
