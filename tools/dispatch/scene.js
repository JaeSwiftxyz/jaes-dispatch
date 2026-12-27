import { buildRoute, CapsuleJourney } from './route.js';
import { ART_LAYOUTS } from './art/palette.js';
import blockUrl from './assets/block.png?url';
import operativeUrl from './assets/operative.png?url';
import capsuleUrl from './assets/capsule.png?url';

function loadImage(source) {
  const image = new Image(); image.src = source; return image;
}
const block = loadImage(blockUrl);
const operative = loadImage(operativeUrl);
const capsule = loadImage(capsuleUrl);
for (const image of [block, operative, capsule]) image.addEventListener('load', () => drawCurrent?.());

function drawPipe(context, route, time) {
  const line = (width, colour, offsetX = 0, offsetY = 0) => {
    context.strokeStyle = colour; context.lineWidth = width; context.lineJoin = 'round'; context.lineCap = 'round';
    context.beginPath(); route.points.forEach((point, index) => index ? context.lineTo(point.x + offsetX, point.y + offsetY) : context.moveTo(point.x + offsetX, point.y + offsetY)); context.stroke();
  };
  // Stand-off shadow, wet cast iron, then a single wet edge.
  line(15, 'rgba(3,8,12,.65)', 4, 3); line(13, '#091118'); line(10, '#405662'); line(7, '#263d49'); line(2, '#819399', -1, -2);
  for (let index = 18; index < route.points.length - 8; index += 25) {
    const point = route.points[index]; context.save(); context.translate(Math.round(point.x), Math.round(point.y)); context.rotate(point.angle);
    context.fillStyle = '#101c25'; context.fillRect(-3, -9, 6, 18); context.fillStyle = '#72848b'; context.fillRect(-2, -8, 3, 16);
    context.fillStyle = '#253a44'; context.fillRect(1, -8, 2, 16); context.fillStyle = '#a2afb0'; context.fillRect(-1, -6, 1, 2); context.fillRect(-1, 5, 1, 2);
    context.fillStyle = '#0a151c'; context.fillRect(-5, -11, 2, 3); context.fillRect(-5, 9, 2, 3); context.restore();
  }
  // Pressure chamber: a subtle operational glow only while the courier is active.
  const point = route.points.find(item => item.distance >= route.holdStart);
  context.strokeStyle = time ? '#86b898' : '#31494f'; context.lineWidth = 1;
  context.beginPath(); context.ellipse(point.x, point.y, 11, 11, 0, 0, Math.PI * 2); context.stroke();
  context.fillStyle = time ? '#b8f55a' : '#375057'; context.fillRect(point.x + 11, point.y - 1, 2, 2);
}

function drawReceiver(context, active, time, portrait) {
  if (!active) return;
  const x = portrait ? 132 : 220, y = portrait ? 522 : 462;
  context.save(); context.globalAlpha = .1 + Math.sin(time * 4) * .025;
  const gradient = context.createRadialGradient(x, y - 8, 2, x, y - 8, 54);
  gradient.addColorStop(0, '#ffe4a2'); gradient.addColorStop(1, 'rgba(255,196,108,0)');
  context.fillStyle = gradient; context.fillRect(x - 56, y - 62, 112, 108); context.restore();
  context.fillStyle = '#d7a15b'; context.fillRect(x - 7, y - 4, 15, 2);
}

function drawCapsule(context, point, failed) {
  context.save(); context.translate(Math.round(point.x), Math.round(point.y)); context.rotate(point.angle);
  context.globalAlpha = .12; context.fillStyle = failed ? '#f07772' : '#b8f55a'; context.fillRect(-15, -10, 30, 20); context.globalAlpha = 1;
  if (capsule.complete) context.drawImage(capsule, -16, -8);
  else { context.fillStyle = failed ? '#f07772' : '#b8f55a'; context.fillRect(-7, -3, 14, 6); }
  if (failed) { context.fillStyle = '#f07772'; context.fillRect(-6, -3, 12, 6); }
  context.restore();
}

let drawCurrent;

export function createScene(canvas, { reducedMotion = false, autoStart = true } = {}) {
  const context = canvas.getContext('2d');
  const journeys = new Set();
  let route, raf = 0, previous = 0, time = 0, destroyed = false, hidden = document.hidden, mode, layout;
  const rain = Array.from({ length: 135 }, (_, index) => ({ x: index * 71 % 480, y: index * 113 % 620, speed: 100 + index % 7 * 20, length: 4 + index % 5 * 2 }));

  function resize() {
    const portrait = innerWidth < 700;
    const nextMode = portrait ? 'portrait' : 'desktop';
    if (mode !== nextMode) {
      mode = nextMode; layout = ART_LAYOUTS[mode]; canvas.width = layout.width; canvas.height = layout.height;
      const nextRoute = buildRoute(layout.route, layout.route.length - 2);
      journeys.forEach(journey => journey.resize(nextRoute)); route = nextRoute;
    }
    context.imageSmoothingEnabled = false;
  }

  function draw(delta = 0) {
    context.clearRect(0, 0, canvas.width, canvas.height);
    if (block.complete && block.naturalWidth) {
      if (mode === 'portrait') context.drawImage(block, 0, 0, 480, 560, 0, 0, 480, 620);
      else context.drawImage(block, 0, 0);
    } else { context.fillStyle = '#101827'; context.fillRect(0, 0, canvas.width, canvas.height); }
    drawPipe(context, route, journeys.size);
    if (!reducedMotion && !hidden) {
      context.lineWidth = 1;
      for (const drop of rain) {
        const y = (drop.y + time * drop.speed) % canvas.height;
        context.strokeStyle = drop.length > 9 ? '#526b7b' : '#314c61'; context.beginPath(); context.moveTo(drop.x, y); context.lineTo(drop.x - 2, y + drop.length); context.stroke();
        if (y > 535 && drop.x % 3 === 0) { context.strokeStyle = '#6f8790'; context.beginPath(); context.moveTo(drop.x - 2, y); context.lineTo(drop.x + 2, y); context.stroke(); }
      }
    }
    const anyTravelling = [...journeys].some(journey => journey.state !== 'failed');
    const frame = anyTravelling ? time % 1.5 < .55 ? 1 : 2 : 0;
    if (operative.complete && operative.naturalWidth) context.drawImage(operative, frame * 48, 0, 48, 48, layout.operative.x, layout.operative.y, 48, 48);
    for (const journey of journeys) {
      if (journey.state === 'done') continue;
      drawCapsule(context, journey.position, journey.state === 'failed');
    }
    drawReceiver(context, anyTravelling, time, mode === 'portrait');
    context.fillStyle = '#6f8790'; context.font = '9px monospace'; context.fillText('INTAKE  /  07', mode === 'portrait' ? 36 : 66, mode === 'portrait' ? 88 : 102);
    const chamber = route.points.find(point => point.distance >= route.holdStart);
    context.fillStyle = anyTravelling ? '#b8f55a' : '#647b82'; context.fillText('PRESSURE', chamber.x - 50, chamber.y - 14);
    context.fillStyle = '#d7a15b'; context.fillText('RECEIVER', mode === 'portrait' ? 108 : 191, mode === 'portrait' ? 560 : 496);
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
