import { SHOP_POSITION } from '../../config';

const EARTH_RADIUS_M = 6371000;
const LOCATION_WAIT_MS = 8000;
const RAD = Math.PI / 180;

/** @returns {number} Metres between two places on the ground. */
export function metresBetween(one, other) {
  const north = (other.latitude - one.latitude) * RAD;
  const east = (other.longitude - one.longitude) * RAD;
  const a = Math.sin(north / 2) ** 2
    + Math.cos(one.latitude * RAD) * Math.cos(other.latitude * RAD) * Math.sin(east / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * How far the phone is from the shop. Only this distance leaves the phone, never
 * the place itself.
 *
 * @param {Geolocation|undefined} geolocation Replaced in tests.
 * @returns {Promise<?number>} Whole metres, or null when the phone does not say.
 */
export function distanceFromShop(geolocation = navigator.geolocation) {
  if (!geolocation) return Promise.resolve(null);
  return new Promise((resolve) => {
    // Some browsers never answer while their permission question is open.
    const timer = setTimeout(() => resolve(null), LOCATION_WAIT_MS * 2);
    const settle = (distance) => { clearTimeout(timer); resolve(distance); };
    geolocation.getCurrentPosition(
      ({ coords }) => {
        const metres = Math.round(metresBetween(SHOP_POSITION, coords));
        settle(Number.isFinite(metres) ? metres : null);
      },
      () => settle(null),
      { enableHighAccuracy: true, timeout: LOCATION_WAIT_MS, maximumAge: 0 },
    );
  });
}
