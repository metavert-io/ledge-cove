// The plan of Ledge Cove: a small cove on a cold northern coast between two granite points, a cobble beach at its head, spruce above,
// a pier on the east ledge with a gangway down to a float, and a dinghy on the float. Mean sea level is y = 0.
// Axes: x east, y up, z south (out to sea). Metres.

// the land's height field (drawn), and the shallow water's patch (simulated) inside it
export const LAND = { size: [200, 180] as [number, number], center: [0, 20] as [number, number], dx: 0.5 };
export const WATER = { x0: -36, x1: 44, z0: -16, z1: 44, dx: 0.25, band: 6 };
// the tide: its range is about 3 m here (spring tides more); a cycle is 12 h 25 min, shown sped up in the page
export const TIDE = { range: 3.2, period: 12.42 * 3600 };

// the pier: from the east ledge out over the water on pilings, its deck well above the highest tides; a gangway hinged at its
// end goes down to the float, which rides the tide between two piling guides
export const PIER = { x: 20, z0: -7, z1: 16, deck: 4.3, width: 2.4, bent: 3.0 };
export const FLOAT = { x: 20, z: 27.5, w: 3.2, l: 7.0, freeboard: 0.42, guides: [[21.9, 24.4], [21.9, 30.6]] as [number, number][] };
export const GANGWAY = { length: 9.6, width: 1.1 };
// the dinghy: a 3.2 m wooden skiff on the float's west side, tied bow and stern to its cleats
export const DINGHY = { length: 3.2, beam: 1.25, depth: 0.5, mass: 95, x: 17.55, z: 27.6 };
export const CLEATS = [[18.45, 25.4], [18.45, 29.6]] as [number, number][];
// moored further out: a lobster boat on a mooring, a bell buoy off the west point, lobster buoys
export const LOBSTER_BOAT = { x: -6, z: 70, heading: -0.4, length: 11 };
export const BELL = { x: -42, z: 62 };
export const POT_BUOYS = [[-14, 34], [-9, 39], [6, 46], [12, 41], [30, 52], [-22, 47], [27, 37]] as [number, number][];
// far off: a lighthouse on a headland to the south-west, its beam sweeping through the fog
export const LIGHTHOUSE = { x: -170, z: 210, height: 24 };
