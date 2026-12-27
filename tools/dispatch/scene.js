import { buildRoute, CapsuleJourney } from './route.js';
import { ART_LAYOUTS } from './art/palette.js';
import engineUrl from './assets/engine.png?url';
import portraitEngineUrl from './assets/engine-portrait.png?url';
import capsuleUrl from './assets/capsule.png?url';

function loadImage(source) { const image = new Image(); image.src = source; return image; }
const engine = loadImage(engineUrl), portraitEngine = loadImage(portraitEngineUrl), capsule = loadImage(capsuleUrl);
for (const image of [engine, portraitEngine, capsule]) image.addEventListener('load', () => drawCurrent?.());

function drawGear(context, x, y, radius, teeth, angle, colour, hub) {
  context.save(); context.translate(x, y); context.rotate(angle);
  context.fillStyle = '#0a1218';
  for (let tooth = 0; tooth < teeth; tooth++) {
    context.save(); context.rotate(tooth / teeth * Math.PI * 2);
    context.fillRect(-3, -radius - 4, 6, 8); context.restore();
  }
  context.beginPath(); context.arc(0, 0, radius, 0, Math.PI * 2); context.fillStyle = colour; context.fill();
  context.beginPath(); context.arc(0, 0, radius - 5, 0, Math.PI * 2); context.fillStyle = '#293b42'; context.fill();
  context.strokeStyle = colour; context.lineWidth = 4;
  for (let spoke = 0; spoke < 6; spoke++) { const a = spoke / 6 * Math.PI * 2; context.beginPath(); context.moveTo(0, 0); context.lineTo(Math.cos(a) * (radius - 8), Math.sin(a) * (radius - 8)); context.stroke(); }
  context.beginPath(); context.arc(0, 0, 9, 0, Math.PI * 2); context.fillStyle = hub; context.fill();
  context.beginPath(); context.arc(-2, -2, 4, 0, Math.PI * 2); context.fillStyle = '#c3c6a1'; context.fill();
  context.restore();
}

function drawBelt(context, route, time) {
  const first = route.points[0], last = route.points.at(-1);
  context.strokeStyle = '#0a131b'; context.lineWidth = 8; context.beginPath(); context.moveTo(first.x - 32, first.y); context.lineTo(first.x + 185, first.y); context.stroke();
  context.fillStyle = '#7d9994';
  for (let x = -32 + (time * 26 % 20); x < 190; x += 20) context.fillRect(first.x + x, first.y - 4, 8, 3);
  // A tiny intake guide rail ties the moving belt to the engine's hopper.
  context.strokeStyle = '#75908d'; context.lineWidth = 2; context.beginPath(); context.moveTo(first.x - 32, first.y - 12); context.lineTo(first.x + 185, first.y - 12); context.stroke();
  if (last) { /* Geometry remains scene-owned; no converter knowledge here. */ }
}

function drawChamber(context, active, time, portrait) {
  const x = portrait ? 363 : 610, y = portrait ? 350 : 382;
  if (!active) return;
  context.save(); context.globalAlpha = .12 + Math.sin(time * 4) * .025;
  const glow = context.createRadialGradient(x, y, 10, x, y, portrait ? 95 : 140);
  glow.addColorStop(0, '#c7e99c'); glow.addColorStop(1, 'rgba(184,245,90,0)');
  context.fillStyle = glow; context.fillRect(x - 150, y - 130, 300, 260); context.restore();
}

function drawCapsule(context, point, failed) {
  context.save(); context.translate(Math.round(point.x), Math.round(point.y)); context.rotate(point.angle);
  context.globalAlpha = .16; context.fillStyle = failed ? '#f07772' : '#b8f55a'; context.fillRect(-17, -10, 34, 20); context.globalAlpha = 1;
  if (capsule.complete && capsule.naturalWidth) context.drawImage(capsule, -16, -8);
  else { context.fillStyle = failed ? '#f07772' : '#b8f55a'; context.fillRect(-7, -3, 14, 6); }
  if (failed) { context.fillStyle = '#f07772'; context.fillRect(-6, -3, 12, 6); }
  context.restore();
}

function drawReceiver(context, active, time, portrait) {
  if (!active) return;
  const x = portrait ? 608 : 1030, y = portrait ? 524 : 600;
  context.save(); context.globalAlpha = .13 + Math.sin(time * 4) * .025;
  const gradient = context.createRadialGradient(x, y - 12, 2, x, y - 12, 68);
  gradient.addColorStop(0, '#ffe4a2'); gradient.addColorStop(1, 'rgba(255,196,108,0)');
  context.fillStyle = gradient; context.fillRect(x - 72, y - 74, 144, 118); context.restore();
  context.fillStyle = '#d7a15b'; context.fillRect(x - 9, y - 4, 18, 2);
}

let drawCurrent;

export function createScene(canvas, { reducedMotion = false, autoStart = true } = {}) {
  const context = canvas.getContext('2d'), journeys = new Set();
  let route, raf = 0, previous = 0, time = 0, destroyed = false, hidden = document.hidden, mode, layout;
  const dust = Array.from({ length: 36 }, (_, index) => ({ x: index * 71 % 1200, y: index * 113 % 760, speed: 4 + index % 4 }));

  function resize() {
    const nextMode = innerWidth < 700 ? 'portrait' : 'desktop';
    if (mode !== nextMode) {
      mode = nextMode; layout = ART_LAYOUTS[mode]; canvas.width = layout.width; canvas.height = layout.height;
      const nextRoute = buildRoute(layout.route, layout.route.length - 2);
      journeys.forEach(journey => journey.resize(nextRoute)); route = nextRoute;
    }
    context.imageSmoothingEnabled = false;
  }

  function draw() {
    context.clearRect(0, 0, canvas.width, canvas.height);
    const plate = mode === 'portrait' ? portraitEngine : engine;
    if (plate.complete && plate.naturalWidth) context.drawImage(plate, 0, 0, canvas.width, canvas.height);
    else { context.fillStyle = '#101827'; context.fillRect(0, 0, canvas.width, canvas.height); }
    const active = journeys.size > 0;
    drawChamber(context, active, time, mode === 'portrait');
    // Static plate gears get moving hubs/teeth at the same positions as the painted chamber.
    const scale = mode === 'portrait' ? .6 : 1;
    drawGear(context, mode === 'portrait' ? 341 : 568, mode === 'portrait' ? 382 : 382, 42 * scale, 16, time * .32, '#ad8352', '#d7a15b');
    drawGear(context, mode === 'portrait' ? 393 : 655, mode === 'portrait' ? 375 : 375, 31 * scale, 13, -time * .45, '#d7a15b', '#e3b779');
    drawGear(context, mode === 'portrait' ? 422 : 704, mode === 'portrait' ? 414 : 414, 22 * scale, 10, time * .65, '#6a8584', '#a8b7a5');
    drawGear(context, mode === 'portrait' ? 505 : 842, mode === 'portrait' ? 395 : 395, 75 * scale, 22, -time * .2, '#b88955', '#d7a15b');
    if (active) drawBelt(context, route, time);
    if (!reducedMotion && !hidden) {
      context.fillStyle = '#84958b';
      for (const mote of dust) { const y = (mote.y - time * mote.speed + 760) % 760; context.globalAlpha = .14 + (mote.x % 3) * .04; context.fillRect(mote.x, y, 1, 1); }
      context.globalAlpha = 1;
    }
    for (const journey of journeys) if (journey.state !== 'done') drawCapsule(context, journey.position, journey.state === 'failed');
    drawReceiver(context, active, time, mode === 'portrait');
    context.fillStyle = '#8b9d9d'; context.font = `${mode === 'portrait' ? 12 : 10}px monospace`;
    context.fillText('INTAKE', mode === 'portrait' ? 76 : 96, mode === 'portrait' ? 340 : 578);
    context.fillStyle = active ? '#b8f55a' : '#71847e'; context.fillText('PRESSURE', mode === 'portrait' ? 482 : 777, mode === 'portrait' ? 448 : 555);
    context.fillStyle = '#d7a15b'; context.fillText('DELIVERY', mode === 'portrait' ? 580 : 1004, mode === 'portrait' ? 555 : 625);
  }
  drawCurrent = () => { if (route) draw(); };

  function frame(now) {
    if (destroyed) return;
    const delta = previous ? Math.min(60, (now - previous) / 1000) : 0; previous = now;
    raf = requestAnimationFrame(frame);
    for (const journey of journeys) journey.tick(delta);
    if (!hidden) { time += Math.min(.1, delta); try { draw(); } catch (error) { console.warn('Dispatch scene frame:', error); } }
    for (const journey of journeys) if (journey.state === 'done') journeys.delete(journey);
  }
  function visibility() { hidden = document.hidden; }
  function motion(event) { reducedMotion = event.matches; journeys.forEach(journey => { journey.reducedMotion = reducedMotion; }); }
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  addEventListener('resize', resize); document.addEventListener('visibilitychange', visibility); media.addEventListener('change', motion);
  resize(); draw();
  if (autoStart) raf = requestAnimationFrame(frame);

  return {
    launch({ delay = 0 } = {}) {
      const journey = new CapsuleJourney(route, { delay, reducedMotion }); journeys.add(journey);
      return {
        ready: () => journey.ready(), fail: () => journey.fail(),
        onArrive: callback => { journey.onArrive(() => { journeys.delete(journey); callback(); }); },
      };
    },
    setReducedMotion(value) { reducedMotion = value; journeys.forEach(journey => { journey.reducedMotion = value; }); },
    resize,
    destroy() { destroyed = true; cancelAnimationFrame(raf); removeEventListener('resize', resize); document.removeEventListener('visibilitychange', visibility); media.removeEventListener('change', motion); journeys.clear(); if (drawCurrent) drawCurrent = null; },
  };
}
