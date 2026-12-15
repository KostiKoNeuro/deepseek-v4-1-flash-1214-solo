// ============================================================================
// MIRAGE BAY: OVERDRIVE — configuration & world constants
// ============================================================================

export const TAU = Math.PI * 2;

// City grid. Roads sit on multiples of 60 (from -180 to 180). Blocks sit between.
export const ROADS = [-180, -120, -60, 0, 60, 120, 180];
export const BLOCKS = [-150, -90, -30, 30, 90, 150];
export const GRID_N = ROADS.length;
export const ROAD_HALF = 8;
export const BLOCK_HALF = 22;
export const GRID_EDGE = 188;          // outer curb of perimeter roads
export const LAND = { x1: -196, x2: 196, z1: -196, z2: 214 };
export const BEACH_Z = 196;            // sand starts here
export const SHORE_Z = 212;            // waterline (land ends)
export const WATER_Y = -0.35;
export const PIER = { x1: -10, x2: 10, z1: 202, z2: 263, deckY: 0.06 };

export const START = { x: -137.8, z: 134.2, yaw: Math.PI };      // courtyard beside Casa Rico, facing north
export const START_CAR = { x: -144.5, z: 125.8, yaw: Math.PI / 2, type: 'pico' };
export const PIER_MARK = { x: 0, z: 239 };
export const TOWER_POS = { x: 30, z: -90 };
export const TOWER_MARK = { x: 30, z: -75 };
export const LIGHTHOUSE = { x: 177, z: 202 };
export const FERRIS = { x: -134, z: 199 };

export const DISTRICTS = [
  { id: 'downtown', name: 'DOWNTOWN MIRAGE' },
  { id: 'midtown', name: 'MIDTOWN' },
  { id: 'oldtown', name: 'OLD TOWN' },
  { id: 'marina', name: 'MARINA BEACH' },
];

export const STREET_NAMES_X = ['Coral Ave', 'Harbor Ave', 'Palm Ave', 'Mirage Blvd', 'Sol Ave', 'Vice Ave', 'Lighthouse Way'];
export const STREET_NAMES_Z = ['Northshore Dr', 'Skyline Blvd', 'Vex Plaza', 'Central Ave', 'Calle Ocho', 'Old Town Rd', 'Ocean Drive'];

// Vehicle catalogue. Units: metres, m/s, m/s^2, radians.
export const CAR_TYPES = {
  pico:      { name: 'Pico',        cls: 'Hatchback',          len: 3.70, wid: 1.72, hgt: 1.46, wheelR: 0.32, wheelbase: 2.35, maxSpeed: 32, accel: 11.5, brake: 24, grip: 7.0, turn: 2.25, mass: 950,  hp: 88,  engine: 92,  drift: 0.6 },
  sol:       { name: 'Sol',         cls: 'Sedan',              len: 4.45, wid: 1.82, hgt: 1.42, wheelR: 0.34, wheelbase: 2.75, maxSpeed: 38, accel: 11.0, brake: 23, grip: 6.6, turn: 2.05, mass: 1300, hp: 105, engine: 80,  drift: 0.55 },
  taxi:      { name: 'Sol Taxi',    cls: 'City Cab',           len: 4.45, wid: 1.82, hgt: 1.48, wheelR: 0.34, wheelbase: 2.75, maxSpeed: 36, accel: 10.5, brake: 22, grip: 6.6, turn: 2.05, mass: 1300, hp: 90,  engine: 80,  drift: 0.55 },
  sport:     { name: 'Mirage GT',   cls: 'Sports Coupe',       len: 4.35, wid: 1.92, hgt: 1.16, wheelR: 0.35, wheelbase: 2.65, maxSpeed: 50, accel: 16.0, brake: 27, grip: 7.4, turn: 2.3,  mass: 1250, hp: 105, engine: 118, drift: 0.72 },
  muscle:    { name: 'Vega V8',     cls: 'Muscle Car',         len: 4.65, wid: 1.94, hgt: 1.30, wheelR: 0.36, wheelbase: 2.85, maxSpeed: 45, accel: 14.5, brake: 23, grip: 6.2, turn: 2.0,  mass: 1500, hp: 110, engine: 88,  drift: 0.82 },
  van:       { name: 'Burro',       cls: 'Cargo Van',          len: 4.90, wid: 2.00, hgt: 2.08, wheelR: 0.36, wheelbase: 3.00, maxSpeed: 29, accel: 8.0,  brake: 19, grip: 6.0, turn: 1.75, mass: 1900, hp: 135, engine: 64,  drift: 0.5 },
  taco:      { name: 'Taco Loco',   cls: 'Food Truck',         len: 4.95, wid: 2.02, hgt: 2.35, wheelR: 0.36, wheelbase: 3.00, maxSpeed: 28, accel: 7.6,  brake: 19, grip: 6.0, turn: 1.75, mass: 2000, hp: 140, engine: 70,  drift: 0.5 },
  suv:       { name: 'Sierra',      cls: 'Sport Utility',      len: 4.70, wid: 2.00, hgt: 1.82, wheelR: 0.38, wheelbase: 2.85, maxSpeed: 34, accel: 10.0, brake: 20, grip: 6.2, turn: 1.85, mass: 1750, hp: 120, engine: 72,  drift: 0.5 },
  limo:      { name: 'The Stretch', cls: 'Limousine',          len: 6.60, wid: 1.95, hgt: 1.50, wheelR: 0.35, wheelbase: 4.30, maxSpeed: 35, accel: 9.0,  brake: 19, grip: 6.4, turn: 1.6,  mass: 2300, hp: 135, engine: 76,  drift: 0.5 },
  police:    { name: 'Cruiser',     cls: 'Mirage Bay PD',      len: 4.70, wid: 1.90, hgt: 1.48, wheelR: 0.35, wheelbase: 2.85, maxSpeed: 43, accel: 13.5, brake: 26, grip: 7.0, turn: 2.15, mass: 1500, hp: 100, engine: 98,  drift: 0.85, isCop: true },
  policeSuv: { name: 'Interceptor', cls: 'Mirage Bay PD',      len: 4.80, wid: 2.02, hgt: 1.86, wheelR: 0.38, wheelbase: 2.90, maxSpeed: 39, accel: 12.0, brake: 24, grip: 6.6, turn: 2.0,  mass: 1800, hp: 125, engine: 88,  drift: 0.8,  isCop: true },
  armored:   { name: 'VEX-1',       cls: 'Armored Transport',  len: 6.30, wid: 2.45, hgt: 2.72, wheelR: 0.46, wheelbase: 4.10, maxSpeed: 31, accel: 11.0, brake: 21, grip: 6.6, turn: 1.6,  mass: 4200, hp: 100, engine: 58,  drift: 0.9,  isCop: true },
};

export const CAR_COLORS = [
  { name: 'Sunset Orange', hex: 0xff7a3d },
  { name: 'Teal',         hex: 0x1fb8b0 },
  { name: 'Cherry Red',   hex: 0xd93b4a },
  { name: 'Cream',        hex: 0xf0e2c4 },
  { name: 'Midnight Blue',hex: 0x1f3d7a },
  { name: 'Lime',         hex: 0xa6d94b },
  { name: 'Hot Pink',     hex: 0xf0559a },
  { name: 'Sunflower',    hex: 0xffc43d },
  { name: 'Violet',       hex: 0x7c56d9 },
  { name: 'Pearl White',  hex: 0xeef1f5 },
  { name: 'Graphite',     hex: 0x343b4a },
  { name: 'Sky Blue',     hex: 0x55b6f2 },
  { name: 'Coral',        hex: 0xff6f61 },
];

export const ZONE_LABELS = {
  downtown: 'DOWNTOWN MIRAGE',
  midtown: 'MIDTOWN',
  oldtown: 'OLD TOWN',
  marina: 'MARINA BEACH',
};

export const SPEED_KMH = 3.6;
