// Feral Gray's leap, as state on the body that leaps (`body.leap`) and the
// pure functions that read and start it. LeapSystem runs it frame by frame.
// It is not a dodge roll: `dodgeRoll.active` stays false throughout, so
// nothing that spares a rolling player spares a leaping one.

// Times the body's roll speed: what an uncharged leap flies at, and a full one.
const LEAP_FLOOR = 1.2;
const LEAP_FULL = 2.2;
const LEAP_FLIGHT = 0.25; // seconds in the air

/** A body's leap, at rest. `phase` is null, 'charging', 'flying' or 'grapple'. */
export function freshLeap() {
  return {
    phase: null,
    charge: 0,               // 0 (the floor) to 1 (full)
    direction: { x: 0, y: 0 },
    turnTimer: 0,            // how long the held direction has been one half of a diagonal
    speed: 0,
    timer: 0,                // seconds left in flight, or until the next grapple hit
    target: null,            // what the grapple holds
    hits: 0,                 // landed or refused so far in this grapple
    attackId: null,          // the last hit's (hitBurst.js)
    landed: false,           // whether the last hit landed on a rival (Act 2)
    lastHp: 0,               // a drop below this breaks the grapple
  };
}

/** In the air or on its prey: the leap owns the body's movement, and its hands. */
export function isLeaping(body) {
  return body.leap.phase === 'flying' || body.leap.phase === 'grapple';
}

/** Launch along `direction` at the speed the charge so far has bought. */
export function startLeap(body, direction) {
  const { charge } = body.leap;
  body.leap = freshLeap();
  body.leap.phase = 'flying';
  body.leap.direction = { x: direction.x, y: direction.y };
  body.leap.speed = leapSpeed(body, charge);
  body.leap.timer = LEAP_FLIGHT;
}

/** How far a leap at this charge (0 to 1) carries the body, in px. */
export function leapReach(body, charge = 0) {
  return leapSpeed(body, charge) * LEAP_FLIGHT;
}

function leapSpeed(body, charge) {
  return body.getRollSpeed() * (LEAP_FLOOR + (LEAP_FULL - LEAP_FLOOR) * charge);
}
