// Tile colors from the approved A+B design. Text colors pass 4.5:1 on their tile.
export const COLORS = {
  green: { bg: '#c9e7d4', fg: '#123d26' },
  orange: { bg: '#ffd8c2', fg: '#5a2208' },
  blue: { bg: '#d6dcff', fg: '#1f2a6b' },
  yellow: { bg: '#fff0a8', fg: '#4d3d00' },
  pink: { bg: '#f4cfe6', fg: '#5c1342' },
  sand: { bg: '#e3e0d8', fg: '#2c2a25' },
}

export function colorFor(name) {
  return COLORS[name] ?? COLORS.sand
}
