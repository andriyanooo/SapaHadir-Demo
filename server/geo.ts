import type { OfficeLocation, RiskFlag } from '../src/types';

const EARTH_RADIUS_METERS = 6371000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c);
}

function decimalPlaces(num: number): number {
  const str = String(num);
  const idx = str.indexOf('.');
  return idx === -1 ? 0 : str.length - idx - 1;
}

export function evaluateGeofence(params: {
  latitude: number;
  longitude: number;
  accuracy: number;
  office: OfficeLocation;
  maxGlobalAccuracy: number;
  isOffsiteRequest: boolean;
  lastPosition?: { lat: number; lng: number; atIso: string } | null;
}): {
  distanceMeters: number;
  insideRadius: boolean;
  accuracyOk: boolean;
  effectiveMaxAccuracy: number;
  riskFlags: RiskFlag[];
} {
  const {
    latitude,
    longitude,
    accuracy,
    office,
    maxGlobalAccuracy,
    isOffsiteRequest,
    lastPosition,
  } = params;

  const distanceMeters = haversineDistanceMeters(
    latitude,
    longitude,
    office.latitude,
    office.longitude
  );
  const insideRadius = distanceMeters <= office.radiusMeters;
  const effectiveMaxAccuracy = Math.min(
    office.maxAccuracyMeters || maxGlobalAccuracy,
    maxGlobalAccuracy
  );
  const accuracyOk = accuracy <= effectiveMaxAccuracy;

  const riskFlags: RiskFlag[] = [];
  if (!insideRadius) {
    riskFlags.push('OUTSIDE_GEOFENCE');
  }
  if (!accuracyOk) {
    riskFlags.push('LOW_ACCURACY');
  }
  if (decimalPlaces(latitude) <= 2 && decimalPlaces(longitude) <= 2) {
    riskFlags.push('LOW_PRECISION');
  }
  if (isOffsiteRequest) {
    riskFlags.push('OFFSITE_REQUEST');
  }
  if (lastPosition) {
    const dtHours =
      (Date.now() - new Date(lastPosition.atIso).getTime()) / (1000 * 60 * 60);
    if (dtHours > 0 && dtHours < 6) {
      const jumpDist = haversineDistanceMeters(
        lastPosition.lat,
        lastPosition.lng,
        latitude,
        longitude
      );
      const speedKmh = jumpDist / 1000 / dtHours;
      if (jumpDist > 30000 && speedKmh > 180) {
        riskFlags.push('SUSPICIOUS_JUMP');
      }
    }
  }

  return {
    distanceMeters,
    insideRadius,
    accuracyOk,
    effectiveMaxAccuracy,
    riskFlags,
  };
}
