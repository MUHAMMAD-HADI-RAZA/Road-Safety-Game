// OpenStreetDrive-owned district metadata. All coordinates use one fixed Karachi projection origin.
export const KARACHI_ORIGIN = Object.freeze({ lat: 24.81, lon: 67.05 });
export const KARACHI_REGIONS = Object.freeze([
  { id: "dha-clifton", label: "DHA · Clifton / Sea View", bbox: [67.0011, 24.8, 67.05, 24.85], pack: "karachi_seaview", ready: true },
  { id: "saddar", label: "Saddar", bbox: [66.99, 24.85, 67.04, 24.89], pack: null, ready: false },
  { id: "shahrah-e-faisal", label: "Shahrah-e-Faisal", bbox: [67.04, 24.82, 67.13, 24.9], pack: null, ready: false },
]);
export const KARACHI_TILE_DEGREES = 0.01;
export const KARACHI_LOAD_RADIUS_TILES = 2;
