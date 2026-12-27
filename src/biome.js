// What the land looks like. A biome is only data, so an editor can change it later:
// edit these values (or add another biome) and call field.setBiome().
export const BIOMES = {
  meadow: {
    ground: '#7f9f48',
    grassColors: ['#7fa344', '#94b552', '#6b933c', '#a9bd62'],
    grassHeight: 0.34,
    grassAmount: 80000,
    flowerColors: ['#fff6e0', '#f3cf4f', '#c9a2e0'],
    flowerAmount: 1300,
    hillHeight: 5,
    wind: 1,
    skyTop: '#6fa9d6',
    skyHorizon: '#dfeae0',
    fog: [55, 260],
    shadeSky: '#dfe9ee',
    shadeGround: '#b3a57a',
    shadeStrength: 2.1,
    sunColor: '#ffe9c4',
    sunStrength: 2.8,
    sunDirection: [-9, 11, 10],
  },
};
