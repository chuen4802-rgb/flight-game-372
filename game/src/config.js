// Course definition for Dawn Patrol: twelve rings loop the archipelago
// and finish with a runway landing at Port Saffron airfield.
export const WORLD = {
  seaLevel: 0,
  ceiling: 950,
  ringRadius: 46,
  runway: { x: 0, z: 0, length: 640, width: 64, heading: 0 },
};

export const RINGS = [
  { x: 0,    y: 205, z: 520,  name: 'Harbour Gate' },
  { x: 620,  y: 260, z: 980,  name: 'Lighthouse Turn' },
  { x: 1250, y: 330, z: 760,  name: 'Pine Ridge' },
  { x: 1580, y: 300, z: 60,   name: 'East Channel' },
  { x: 1320, y: 390, z: -720, name: 'Volcano Shoulder' },
  { x: 640,  y: 320, z: -1180, name: 'Turbine Hill' },
  { x: -80,  y: 250, z: -1420, name: 'South Shoals' },
  { x: -820, y: 340, z: -1080, name: 'Coral Bay' },
  { x: -1420, y: 420, z: -420, name: 'West Peak' },
  { x: -1500, y: 320, z: 420,  name: 'Mist Falls' },
  { x: -940, y: 260, z: 1080, name: 'Old Town' },
  { x: -380, y: 215, z: 760,  name: 'Final Approach' },
];

export const START = { x: 0, y: 215, z: -260, heading: 0, speed: 68 };

export const SCORE = {
  ringBase: 1000,
  centreBonus: 500,
  comboStep: 150,
  landingBonus: 2500,
  smoothLandingBonus: 1000,
};
