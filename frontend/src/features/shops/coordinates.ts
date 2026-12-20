export type Point = { latitude: number; longitude: number };

export function validCoordinates(latitude: number, longitude: number) {
  return Number.isFinite(latitude) && Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
}

export function parseCoordinates(latitude: string, longitude: string): Point | null {
  const decimal = /^-?\d+(?:\.\d+)?$/;
  const lat = latitude.trim();
  const lon = longitude.trim();
  if (!decimal.test(lat) || !decimal.test(lon)) return null;
  const point = { latitude: Number(lat), longitude: Number(lon) };
  return validCoordinates(point.latitude, point.longitude) ? point : null;
}
