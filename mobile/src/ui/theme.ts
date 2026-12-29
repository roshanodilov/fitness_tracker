export const color = {
  lime: '#d4f544',
  limeSoft: '#eefbc0',
  limeInk: '#4d6000',
  ink: '#131412',
  mute: '#6d7167',
  bg: '#f3f4ee',
  card: '#ffffff',
  line: '#e6e8df',
  chip: '#ebece5',
  dark: '#151614',
  darkChip: '#262724',
  red: '#b4321c',
  redSoft: '#fde3de',
  amber: '#8a5700',
  amberSoft: '#fff3d6',
  blueSoft: '#cfe3ff',
} as const;

export const font = {
  regular: 'Onest_400Regular',
  medium: 'Onest_500Medium',
  semibold: 'Onest_600SemiBold',
  bold: 'Onest_700Bold',
} as const;

/** Высота плавающей навигации вместе с отступом. */
export const NAV_SPACE = 104;
/** На планшете и в браузере содержимое не растягивается на всю ширину. */
export const MAX_WIDTH = 560;
