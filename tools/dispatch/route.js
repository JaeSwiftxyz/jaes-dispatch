export const JOURNEY_SECONDS = 5;
const clamp = value => Math.max(0, Math.min(1, value));
const ease = value => { const t = clamp(value); return t * t * (3 - 2 * t); };

function sample(points, step = 2) {
  const output = [];
  for (let index = 0; index < points.length - 1; index++) {
    const [x0, y0] = points[index], [x1, y1] = points[index + 1], length = Math.hypot(x1 - x0, y1 - y0), count = Math.max(1, Math.ceil(length / step));
    for (let part = 0; part < count; part++) {
      const progress = part / count, x = x0 + (x1 - x0) * progress, y = y0 + (y1 - y0) * progress;
      output.push({ x, y, angle: Math.atan2(y1 - y0, x1 - x0), distance: output.length ? output.at(-1).distance + Math.hypot(x - output.at(-1).x, y - output.at(-1).y) : 0 });
    }
  }
  const last = points.at(-1), previous = output.at(-1), penultimate = points.at(-2);
  output.push({ x: last[0], y: last[1], angle: Math.atan2(last[1] - penultimate[1], last[0] - penultimate[0]), distance: previous.distance + Math.hypot(last[0] - previous.x, last[1] - previous.y) });
  return output;
}

export function buildRoute(points, holdIndex = points.length - 2) {
  if (!Array.isArray(points) || points.length < 2) throw new Error('A pipe route needs at least two points.');
  const sampled = sample(points), length = sampled.at(-1).distance;
  const holdPoint = points[Math.max(1, Math.min(points.length - 2, holdIndex))];
  const holdDistance = sampled.reduce((nearest, point) => Math.hypot(point.x - holdPoint[0], point.y - holdPoint[1]) < Math.hypot(nearest.x - holdPoint[0], nearest.y - holdPoint[1]) ? point : nearest, sampled[0]).distance;
  const centre = sampled.find(point => point.distance >= holdDistance);
  const hold = Array.from({ length: 32 }, (_, index) => {
    const angle = index / 32 * Math.PI * 2;
    return { x: centre.x + Math.cos(angle) * 9, y: centre.y + Math.sin(angle) * 9, angle: angle + Math.PI / 2 };
  });
  return { points: sampled, hold, holdStart: holdDistance, length };
}

export const journeyDuration = () => JOURNEY_SECONDS;
export function pointAt(route, distance) {
  const target = Math.max(0, Math.min(route.length, distance));
  let low = 0, high = route.points.length - 1;
  while (low < high - 1) { const middle = (low + high) >> 1; if (route.points[middle].distance <= target) low = middle; else high = middle; }
  const start = route.points[low], end = route.points[high], span = end.distance - start.distance, progress = span ? (target - start.distance) / span : 0;
  return { x: start.x + (end.x - start.x) * progress, y: start.y + (end.y - start.y) * progress, angle: start.angle };
}

export class CapsuleJourney {
  constructor(route, { delay = 0, reducedMotion = false } = {}) {
    this.route = route;
    this.delay = delay;
    this.reducedMotion = reducedMotion;
    this.elapsed = 0;
    this.travelElapsed = 0;
    this.state = 'waiting';
    this.distance = 0;
    this.holdElapsed = 0;
    this.exitElapsed = 0;
    this.failedElapsed = 0;
    this.isReady = false;
    this.arrived = null;
    this.progress = 0;
  }

  onArrive(callback) { this.arrived = callback; return this; }
  ready() { this.isReady = true; }
  fail() { if (!['done', 'failed'].includes(this.state)) { this.state = 'failed'; this.isReady = true; } }
  resize(route) { const progress = this.progress; this.route = route; this.distance = progress * route.length; }
  get position() {
    const point = this.state === 'holding' ? this.route.hold[Math.floor(this.holdElapsed * 18) % this.route.hold.length] : pointAt(this.route, this.distance);
    return { ...point, progress: this.progress };
  }

  tick(seconds) {
    const delta = Math.max(0, seconds);
    if (this.state === 'failed') { this.failedElapsed += delta; if (this.failedElapsed >= 2) this.state = 'done'; return this.state; }
    this.elapsed += delta;
    if (this.state === 'waiting') { if (this.elapsed >= this.delay) { this.state = 'travelling'; } else return; }
    if (this.state === 'holding') {
      this.holdElapsed += delta;
      if (this.isReady && this.holdElapsed >= 1) this.state = 'travelling';
    }
    if (this.state === 'travelling') {
      this.travelElapsed = Math.max(0, Math.min(JOURNEY_SECONDS, this.travelElapsed) + delta);
      const progress = this.reducedMotion ? clamp(this.travelElapsed / JOURNEY_SECONDS) : ease(this.travelElapsed / JOURNEY_SECONDS);
      this.distance = progress * this.route.length;
      if (!this.isReady && this.distance >= this.route.holdStart) { this.distance = this.route.holdStart; this.state = 'holding'; }
      this.progress = this.distance / this.route.length;
      if (this.distance >= this.route.length && this.travelElapsed >= JOURNEY_SECONDS) this.state = 'exiting';
    }
    if (this.state === 'exiting') {
      this.exitElapsed += delta;
      this.state = 'done';
      this.arrived?.();
    }
    return this.state;
  }
}
