export type OpticalData = Record<string, string | number | boolean | null>;

const number = (value: unknown) => {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};
const round = (value: number, digits = 2) => Number(value.toFixed(digits));

/** Convert a sphero-cylindrical prescription to its equivalent transposed form. */
export function transposeCylinder(sphere: unknown, cylinder: unknown, axis: unknown) {
  const s = number(sphere); const c = number(cylinder); const a = number(axis);
  if (s === null || c === null || a === null) return null;
  const normalizedAxis = ((a % 180) + 180) % 180;
  return { sphere: round(s + c), cylinder: round(-c), axis: (normalizedAxis + 90) % 180 };
}

/** Calculates near addition from recorded distance and near spherical values. */
export function calculateAddition(distanceSphere: unknown, nearSphere: unknown) {
  const distance = number(distanceSphere); const near = number(nearSphere);
  return distance === null || near === null ? null : round(near - distance);
}

/** Radius in millimetres for a keratometric power in dioptres (n = 1.3375). */
export function keratometryRadiusFromDiopters(diopters: unknown) {
  const power = number(diopters);
  return power === null || power <= 0 ? null : round(337.5 / power);
}

/** Converts a spectacle-plane power to the corneal plane using vertex distance. */
export function vertexConvertedPower(spectaclePower: unknown, vertexDistanceMm: unknown) {
  const power = number(spectaclePower); const vertexMm = number(vertexDistanceMm);
  if (power === null || vertexMm === null || vertexMm < 0) return null;
  const denominator = 1 - (vertexMm / 1000) * power;
  return Math.abs(denominator) < 0.000001 ? null : round(power / denominator);
}

export function copyEyeData(data: OpticalData, from: "od", to: "os"): OpticalData {
  const copied: OpticalData = { ...data };
  for (const [key, value] of Object.entries(data)) {
    if (key.startsWith(from + "_")) {
      copied[to + key.slice(from.length)] = value;
    } else if (key.includes("_" + from + "_")) {
      copied[key.replace("_" + from + "_", "_" + to + "_")] = value;
    } else if (key.endsWith("_" + from)) {
      copied[key.slice(0, -from.length) + to] = value;
    }
  }
  return copied;
}
