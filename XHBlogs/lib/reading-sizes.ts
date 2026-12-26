export const readingDevices = [
  {label:'电脑端', body:'desktopBodyPx', equation:'desktopEquationPx'},
  {label:'手机端', body:'mobileBodyPx', equation:'mobileEquationPx'},
] as const;

export const readingSizeKeys = readingDevices.flatMap(({body,equation}) => [body,equation]);
export type ReadingSizeKey = typeof readingSizeKeys[number];
export const minReadingSize = 16;
export const maxReadingSize = 30;

export function isReadingSize(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) &&
    value >= minReadingSize && value <= maxReadingSize;
}
