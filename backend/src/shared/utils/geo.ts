// Fórmula de Haversine: distância em metros entre dois pontos GPS
export function haversineDistance(
  lat1: number, lon1: number,
  lat2: number, lon2: number
): number {
  const R = 6371000  // raio da Terra em metros
  const toRad = (deg: number) => (deg * Math.PI) / 180

  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2

  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function isInsideGeofence(
  deviceLat: number,
  deviceLon: number,
  centerLat: number,
  centerLon: number,
  radiusMeters: number
): { passed: boolean; distanceMeters: number } {
  const distanceMeters = haversineDistance(deviceLat, deviceLon, centerLat, centerLon)
  return { passed: distanceMeters <= radiusMeters, distanceMeters }
}
