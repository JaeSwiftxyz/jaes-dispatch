import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildRoute, CapsuleJourney, journeyDuration, JOURNEY_SECONDS } from '../route.js';

const path = [[80, 72], [112, 92], [330, 92], [390, 128], [390, 420], [260, 450], [150, 450]];

describe('pipe route', () => {
  it('samples a finite centreline with tangents and a pressure chamber', () => {
    const route = buildRoute(path, path.length - 2);
    expect(route.points.length).toBeGreaterThan(20);
    expect(route.length).toBeGreaterThan(800);
    expect(route.holdStart).toBeGreaterThan(route.length * .75);
    expect(route.holdStart).toBeLessThan(route.length);
    expect(journeyDuration(route)).toBeCloseTo(5);
    for (const point of route.points) {
      expect(Number.isFinite(point.x)).toBe(true);
      expect(Number.isFinite(point.y)).toBe(true);
      expect(Number.isFinite(point.angle)).toBe(true);
    }
  });
});

describe('capsule synchronisation', () => {
  let journey, arrivals;
  beforeEach(() => {
    arrivals = vi.fn();
    journey = new CapsuleJourney(buildRoute(path, path.length - 2));
    journey.onArrive(arrivals);
  });

  it('gives an early conversion the full five-second journey and arrives once', () => {
    journey.ready();
    journey.tick(4.8);
    expect(arrivals).not.toHaveBeenCalled();
    journey.tick(.3);
    journey.tick(2);
    expect(arrivals).toHaveBeenCalledTimes(1);
    expect(journeyDuration(journey.route)).toBe(JOURNEY_SECONDS);
  });

  it('holds a slow conversion in the pressure chamber', () => {
    journey.tick(5.2);
    expect(journey.state).toBe('holding');
    expect(arrivals).not.toHaveBeenCalled();
    journey.tick(4);
    expect(arrivals).not.toHaveBeenCalled();
    journey.ready();
    journey.tick(1);
    expect(arrivals).toHaveBeenCalledTimes(1);
  });

  it('returns failures without a delivery', () => {
    journey.tick(2);
    journey.fail();
    journey.tick(1);
    expect(journey.state).toBe('failed');
    journey.tick(5);
    expect(journey.state).toBe('done');
    expect(arrivals).not.toHaveBeenCalled();
    journey.tick(2);
    expect(arrivals).not.toHaveBeenCalled();
  });

  it('honours staggered intake and both same-tick ready/arrival orders', () => {
    journey.tick(4.5);
    journey.ready();
    journey.tick(1.1);
    expect(arrivals).toHaveBeenCalledTimes(1);
    const delayed = new CapsuleJourney(buildRoute(path, path.length - 2), { delay: .5 });
    const arrived = vi.fn(); delayed.onArrive(arrived); delayed.ready();
    delayed.tick(4.9); expect(arrived).not.toHaveBeenCalled();
    delayed.tick(.2); expect(arrived).toHaveBeenCalledTimes(1);
  });

  it('preserves route progress when resized and keeps reduced-motion timing', () => {
    journey.tick(2);
    const before = journey.position;
    journey.resize(buildRoute(path.map(([x, y]) => [x * .6, y * .6]), path.length - 2));
    expect(journey.progress).toBeCloseTo(before.progress, 1);
    const reduced = new CapsuleJourney(buildRoute(path, path.length - 2), { reducedMotion: true });
    reduced.ready(); reduced.tick(4.9); expect(reduced.state).not.toBe('done'); reduced.tick(.2);
    expect(reduced.state).toBe('done');
  });
});
