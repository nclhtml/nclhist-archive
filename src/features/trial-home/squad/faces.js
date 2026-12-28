// Where each painted card's face is (fractions of width and height), so
// profile pictures can zoom straight onto it. Cards not listed use DEFAULT_FACE.
export const DEFAULT_FACE = [0.42, 0.24];

export const FACES = {
  'churchill-3': [0.32, 0.24],
  'churchill-5': [0.52, 0.25],
  'clemenceau-5': [0.46, 0.25],
  'gorbachev-3': [0.4, 0.17],
  'gorbachev-5': [0.36, 0.26],
  'gorbachev-xmas': [0.4, 0.28],
  'ito-4': [0.35, 0.23],
  'kennedy-3': [0.33, 0.22],
  'kennedy-4': [0.4, 0.28],
  'khrushchev-4': [0.42, 0.35],
  'lloydgeorge-4': [0.5, 0.22],
  'meiji-3': [0.5, 0.25],
  'meiji-4': [0.42, 0.2],
  'nixon-4': [0.35, 0.23],
  'reagan-4': [0.52, 0.3],
  'roosevelt-3': [0.45, 0.17],
  'roosevelt-5': [0.37, 0.27],
  'sun-3': [0.47, 0.23],
  'sun-5': [0.35, 0.2],
  'wilhelm-5': [0.37, 0.28],
  'wilson-3': [0.42, 0.15],
  'wilson-4': [0.45, 0.22],
  'youde-3': [0.42, 0.23],
  'wilhelm-3': [0.46, 0.19],
  'clemenceau-3': [0.46, 0.23],
  'truman-3': [0.42, 0.24],
  'eisenhower-3': [0.48, 0.13],
  'degaulle-3': [0.44, 0.14],
  'reagan-3': [0.44, 0.17],
  'nixon-3': [0.36, 0.27],
  'lloydgeorge-3': [0.53, 0.28],
  'nicholas-3': [0.45, 0.17],
  'franzferdinand-3': [0.43, 0.17],
  'orlando-3': [0.45, 0.2],
  'chamberlain-3': [0.6, 0.2],
  'marshall-3': [0.42, 0.18],
  'macarthur-3': [0.53, 0.15],
  'brezhnev-3': [0.4, 0.27],
  'thatcher-3': [0.47, 0.22],
  'georgev-3': [0.42, 0.2],
  'victoria-3': [0.43, 0.38],
  'molotov-3': [0.48, 0.2],
  'carter-3': [0.52, 0.26]
};

// Background size and offset (px) that put the face in the middle of a round avatar.
export function faceCrop(id, size, zoom = 2.4) {
  const [fx, fy] = FACES[id] || DEFAULT_FACE;
  const width = size * zoom;
  const height = width * 1.5;
  const clamp = (value, min) => Math.min(0, Math.max(min, value));
  return {
    backgroundSize: `${width}px ${height}px`,
    backgroundPosition: `${clamp(size / 2 - fx * width, size - width)}px ${clamp(size / 2 - fy * height, size - height)}px`
  };
}
