// Turbo-Werkstatt P2: independent distance policy, in world metres.
export const NATURE_CELL = 64;
export const NATURE_LIMITS = Object.freeze([45, 120]);
export const NATURE_HYSTERESIS = 8;
export function distanceToBounds(x,z,b) {
  return Math.hypot(Math.max(b.minX-x,0,x-b.maxX),Math.max(b.minZ-z,0,z-b.maxZ));
}
export function selectLevel(distance, previous = -1) {
  const [near,mid] = NATURE_LIMITS, h = NATURE_HYSTERESIS;
  if(previous===0) return distance>mid+h?2:distance>near+h?1:0;
  if(previous===1) return distance<near-h?0:distance>mid+h?2:1;
  if(previous===2) return distance<near-h?0:distance<mid-h?1:2;
  return distance<=near?0:distance<=mid?1:2;
}
