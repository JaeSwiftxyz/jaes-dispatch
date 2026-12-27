import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// The shared primitives in build-art.js are deliberately small and deterministic.
export function buildEngineArt({ canvas, rect, line, poly, ellipse, pixel, png, C, rgba, noise }) {
  const random = noise(82473);
  const dark = C[1], deep = C[12], edge = C[17], steel = C[67], light = C[68], brass = C[33], copper = C[41], teal = C[20];

  function workshop(image, width, height) {
    rect(image, 0, 0, width, height, dark);
    for (let y = 0; y < height * .63; y++) {
      const shade = Math.round(y / height * 9);
      rect(image, 0, y, width, 1, [13 + shade, 22 + shade, 31 + shade, 255]);
    }
    // Receding wall plates and structural shadows, not a flat fill.
    for (let x = 0; x < width; x += 155) {
      rect(image, x + 3, 110, 3, height * .53, rgba('#30414a', 100));
      rect(image, x + 7, 115, 1, height * .48, rgba('#64747a', 55));
    }
    for (let y = 155; y < height * .62; y += 112) {
      rect(image, 0, y, width, 3, rgba('#0b151e', 180));
      rect(image, 0, y + 3, width, 1, rgba('#52656b', 70));
    }
    // Overhead beams, conduit and workshop service runs.
    rect(image, 0, 116, width, 15, C[3]); rect(image, 0, 116, width, 3, C[7]);
    for (let x = 28; x < width; x += 92) { rect(image, x, 129, 5, 33, C[5]); rect(image, x - 2, 158, 9, 4, C[8]); }
    for (let run = 0; run < 3; run++) {
      const y = 164 + run * 11;
      line(image, 0, y, width * .72, y, run === 1 ? C[6] : C[5], 3);
      line(image, width * .72, y, width * .72 + 65, y + 35, C[5], 3);
    }
    // Distant control cabinets and shelves give the room a purpose.
    for (const x of [38, width - 185]) {
      rect(image, x, 250, 130, 250, C[4]); rect(image, x + 5, 256, 120, 238, C[6]);
      for (let y = 278; y < 475; y += 42) {
        rect(image, x + 14, y, 102, 25, C[3]); rect(image, x + 14, y, 102, 2, C[8]);
        for (let led = 0; led < 4; led++) rect(image, x + 24 + led * 18, y + 10, 4, 4, rgba(led === 0 ? '#b8f55a' : '#71827d', 130));
        rect(image, x + 93, y + 8, 11, 8, C[10]);
      }
    }
    // Floor plates, grime and shallow oil reflections.
    rect(image, 0, height * .78, width, height * .22, C[12]);
    rect(image, 0, height * .78, width, 4, C[16]);
    for (let y = height * .81; y < height; y += 28) {
      line(image, 0, y, width, y + 3, rgba('#35474c', 150));
      for (let x = 0; x < width; x += 118) rect(image, x, y + 1, 2, 16, rgba('#0b171e', 200));
    }
    for (let index = 0; index < 70; index++) {
      const x = random() * width, y = height * .81 + random() * height * .16, w = 5 + random() * 42;
      rect(image, x, y, w, random() > .8 ? 2 : 1, rgba(index % 5 === 0 ? '#aa8351' : '#526e76', 18 + random() * 32));
    }
  }

  function bolt(image, x, y, size = 3) {
    rect(image, x, y, size, size, C[9]); pixel(image, x + size - 1, y + size - 1, C[2]);
    if (size > 2) pixel(image, x + 1, y + 1, C[10]);
  }
  function seam(image, x, y, width, height, vertical = false) {
    rect(image, x, y, width, height, C[2]);
    if (vertical) rect(image, x + 1, y, 1, height, rgba('#74858a', 110));
    else rect(image, x, y + 1, width, 1, rgba('#74858a', 100));
  }
  function panel(image, x, y, width, height, fill, highlight = edge) {
    rect(image, x, y, width, height, C[2]);
    rect(image, x + 2, y + 2, width - 4, height - 4, fill);
    rect(image, x + 2, y + 2, width - 4, 2, highlight);
    rect(image, x + 2, y + height - 3, width - 4, 1, C[10]);
    for (const [bx, by] of [[x + 5, y + 5], [x + width - 8, y + 5], [x + 5, y + height - 8], [x + width - 8, y + height - 8]]) bolt(image, bx, by, 2);
  }
  function pipe(image, points, width, colour, highlight) {
    for (let index = 0; index < points.length - 1; index++) {
      const [x0, y0] = points[index], [x1, y1] = points[index + 1];
      line(image, x0 + 3, y0 + 4, x1 + 3, y1 + 4, rgba('#030a10', 170), width + 3);
      line(image, x0, y0, x1, y1, C[1], width + 2);
      line(image, x0, y0, x1, y1, colour, width);
      line(image, x0 - 1, y0 - 2, x1 - 1, y1 - 2, highlight, 2);
    }
    for (let index = 1; index < points.length - 1; index++) {
      const [x, y] = points[index];
      rect(image, x - width / 2 - 2, y - width / 2 - 2, width + 4, width + 4, C[8]);
      rect(image, x - width / 2 - 1, y - width / 2 - 1, width + 2, width + 2, C[9]);
    }
  }
  function gear(image, cx, cy, radius, teeth, fill = brass) {
    for (let tooth = 0; tooth < teeth; tooth++) {
      const angle = tooth / teeth * Math.PI * 2;
      const x = cx + Math.cos(angle) * (radius + 3), y = cy + Math.sin(angle) * (radius + 3);
      rect(image, Math.round(x - 3), Math.round(y - 3), 6, 6, fill);
      pixel(image, x - 1, y - 2, C[35]);
    }
    ellipse(image, cx, cy, radius, radius, C[2]);
    ellipse(image, cx, cy, radius - 3, radius - 3, fill);
    ellipse(image, cx, cy, radius - 9, radius - 9, C[32]);
    ellipse(image, cx, cy, radius - 12, radius - 12, C[8]);
    for (let spoke = 0; spoke < 6; spoke++) {
      const angle = spoke / 6 * Math.PI * 2;
      line(image, cx, cy, cx + Math.cos(angle) * (radius - 13), cy + Math.sin(angle) * (radius - 13), fill, 5);
    }
    ellipse(image, cx, cy, 10, 10, C[32]); ellipse(image, cx - 2, cy - 2, 5, 5, C[34]);
  }
  function gauge(image, cx, cy, radius, active = false) {
    ellipse(image, cx, cy, radius + 4, radius + 4, C[1]); ellipse(image, cx, cy, radius + 2, radius + 2, C[32]);
    ellipse(image, cx, cy, radius, radius, C[35]);
    for (let tick = 0; tick < 10; tick++) {
      const angle = (-220 + tick * 26) * Math.PI / 180;
      line(image, cx + Math.cos(angle) * (radius - 5), cy + Math.sin(angle) * (radius - 5), cx + Math.cos(angle) * (radius - 2), cy + Math.sin(angle) * (radius - 2), C[31], 1);
    }
    const angle = active ? -.7 : -2.15;
    line(image, cx, cy, cx + Math.cos(angle) * (radius - 7), cy + Math.sin(angle) * (radius - 7), active ? C[24] : C[43], 2);
    ellipse(image, cx, cy, 2, 2, C[1]);
  }
  function hazard(image, x, y, width = 68) {
    rect(image, x, y, width, 15, C[33]);
    for (let stripe = -10; stripe < width + 15; stripe += 12) poly(image, [[x + stripe, y + 15], [x + stripe + 7, y + 15], [x + stripe + 15, y], [x + stripe + 8, y]], C[1]);
  }
  function label(image, x, y, text, width, accent = C[34]) {
    panel(image, x, y, width, 25, C[13], C[7]);
    // Tiny engraved marks remain decorative; HTML carries the actual readable labels.
    for (let index = 0; index < text.length; index++) {
      const code = text.charCodeAt(index);
      for (let bit = 0; bit < 5; bit++) if (code & (1 << bit)) rect(image, x + 8 + index * 5, y + 7 + bit * 2, 3, 1, accent);
    }
  }

  function engine(width, height, portrait = false) {
    const image = canvas(width, height, C[1]);
    workshop(image, width, height);
    const scale = width / 1200, ox = portrait ? -22 : 0, oy = portrait ? -5 : 0;
    const X = value => Math.round((value + ox) * scale), Y = value => Math.round((value + oy) * (portrait ? 1.04 : 1));
    const box = (x, y, w, h, fill, hi) => panel(image, X(x), Y(y), Math.round(w * scale), Math.round(h * (portrait ? 1.04 : 1)), fill, hi);

    // Feet and the heavy welded machine bed.
    box(190, 585, 790, 34, C[15]);
    box(230, 619, 54, 48, C[13]); box(866, 619, 54, 48, C[13]);
    box(246, 661, 32, 12, C[8]); box(878, 661, 32, 12, C[8]);
    box(176, 572, 816, 17, C[16]);
    hazard(image, X(250), Y(592), Math.round(690 * scale));

    // Intake conveyor, rollers and the broad file hopper.
    box(82, 455, 330, 42, C[14]);
    box(99, 425, 270, 33, C[16]);
    for (let roller = 0; roller < 8; roller++) {
      ellipse(image, X(120 + roller * 32), Y(461), Math.round(13 * scale), Math.round(13 * scale), C[8]);
      ellipse(image, X(120 + roller * 32), Y(461), Math.round(8 * scale), Math.round(8 * scale), C[17]);
      line(image, X(120 + roller * 32), Y(461), X(120 + roller * 32 + 5), Y(461), C[10], 2);
    }
    box(65, 496, 324, 19, C[16]);
    for (let leg = 0; leg < 3; leg++) { box(104 + leg * 106, 515, 13, 62, C[13]); }
    poly(image, [[X(96), Y(398)], [X(191), Y(398)], [X(216), Y(426)], [X(78), Y(426)]], C[17]);
    poly(image, [[X(104), Y(402)], [X(183), Y(402)], [X(199), Y(420)], [X(88), Y(420)]], C[1]);
    box(105, 360, 66, 43, C[20]);
    box(111, 368, 54, 26, C[19]);
    label(image, X(111), Y(425), 'IN', 62, C[24]);

    // Main pressure vessel and flanges.
    box(419, 227, 385, 302, C[15]);
    box(435, 246, 352, 265, C[20]);
    for (let flange = 0; flange < 3; flange++) {
      box(400 + flange * 130, 214, 18, 326, C[16]);
      for (let boltY = 236; boltY < 530; boltY += 42) { bolt(image, X(405 + flange * 130), Y(boltY), 3); bolt(image, X(412 + flange * 130), Y(boltY + 14), 2); }
    }
    // Cutaway front panel: a real framed chamber, not a glowing rectangle.
    box(464, 285, 294, 190, C[13]);
    box(479, 300, 264, 160, C[1]);
    box(489, 312, 244, 136, C[12]);
    rect(image, X(493), Y(315), Math.round(234 * scale), 4, rgba('#88a8a5', 100));
    // Visible mechanism inside the chamber.
    gear(image, X(568), Y(382), Math.round(42 * scale), 16, C[32]);
    gear(image, X(655), Y(375), Math.round(31 * scale), 13, C[33]);
    gear(image, X(704), Y(414), Math.round(22 * scale), 10, C[17]);
    box(514, 425, 191, 12, C[16]);
    for (let rod = 0; rod < 4; rod++) {
      rect(image, X(528 + rod * 43), Y(343), Math.round(7 * scale), Math.round(66 * scale), C[9]);
      rect(image, X(529 + rod * 43), Y(343), 2, Math.round(66 * scale), C[10]);
      box(523 + rod * 43, 337, 16, 9, C[16]);
    }
    // Pressure sight-glass and graduated marks.
    box(715, 310, 19, 116, C[16]);
    box(719, 319, 11, 87, C[1]);
    rect(image, X(721), Y(365), Math.round(7 * scale), Math.round(39 * scale), rgba('#a4d7b0', 150));
    for (let tick = 0; tick < 6; tick++) rect(image, X(711), Y(326 + tick * 15), 5, 1, C[9]);
    gauge(image, X(608), Y(261), Math.round(25 * scale), false);
    gauge(image, X(675), Y(261), Math.round(20 * scale), false);

    // Flywheel, drive belt and motor outside the pressure vessel.
    gear(image, X(842), Y(395), Math.round(75 * scale), 22, C[33]);
    gear(image, X(842), Y(395), Math.round(55 * scale), 16, C[16]);
    ellipse(image, X(842), Y(395), Math.round(16 * scale), Math.round(16 * scale), C[1]);
    ellipse(image, X(839), Y(392), Math.round(8 * scale), Math.round(8 * scale), C[9]);
    line(image, X(782), Y(330), X(817), Y(330), C[9], 10);
    line(image, X(782), Y(330), X(817), Y(330), C[17], 4);
    box(825, 472, 126, 60, C[13]);
    for (let fin = 0; fin < 7; fin++) box(837 + fin * 15, 480, 7, 42, C[16]);
    line(image, X(842), Y(470), X(842), Y(447), C[32], 7);
    // Belt loop, with a dark inner gap and worn edge.
    line(image, X(777), Y(313), X(895), Y(325), C[1], 9); line(image, X(777), Y(313), X(895), Y(325), C[9], 2);
    line(image, X(777), Y(464), X(895), Y(476), C[1], 9); line(image, X(777), Y(464), X(895), Y(476), C[9], 2);
    line(image, X(777), Y(313), X(777), Y(464), C[1], 9); line(image, X(895), Y(325), X(895), Y(476), C[1], 9);

    // Exhaust, cooling and a network of pipes with visible couplings.
    pipe(image, [[X(468), Y(225)], [X(468), Y(184)], [X(390), Y(184)], [X(390), Y(265)]], Math.round(15 * scale), C[16], C[9]);
    pipe(image, [[X(775), Y(240)], [X(842), Y(240)], [X(875), Y(184)], [X(1030), Y(184)], [X(1030), Y(447)]], Math.round(13 * scale), C[16], C[9]);
    pipe(image, [[X(530), Y(528)], [X(530), Y(560)], [X(698), Y(560)], [X(698), Y(529)]], Math.round(11 * scale), C[20], C[22]);
    pipe(image, [[X(932), Y(480)], [X(1000), Y(480)], [X(1000), Y(548)], [X(1080), Y(548)]], Math.round(14 * scale), C[33], C[35]);
    for (const [x, y] of [[468, 184], [875, 184], [1030, 300], [530, 560], [698, 560], [1000, 480]]) {
      box(x - 8, y - 8, 16, 16, C[33]); bolt(image, X(x - 3), Y(y - 3), 2);
    }
    // Cooling stack with a real fan grille.
    box(304, 244, 80, 106, C[13]);
    ellipse(image, X(344), Y(295), Math.round(31 * scale), Math.round(31 * scale), C[8]);
    ellipse(image, X(344), Y(295), Math.round(25 * scale), Math.round(25 * scale), C[1]);
    for (let blade = 0; blade < 6; blade++) {
      const angle = blade / 6 * Math.PI * 2;
      line(image, X(344), Y(295), X(344 + Math.cos(angle) * 22), Y(295 + Math.sin(angle) * 22), C[16], 5);
    }
    ellipse(image, X(344), Y(295), Math.round(5 * scale), Math.round(5 * scale), C[10]);
    for (let grille = 0; grille < 6; grille++) { line(image, X(316 + grille * 11), Y(267), X(316 + grille * 11), Y(323), C[8], 2); }

    // Output assembly, inspection light and a collection drawer.
    box(945, 407, 145, 106, C[15]);
    box(957, 421, 120, 68, C[1]);
    box(966, 432, 101, 43, C[13]);
    rect(image, X(972), Y(438), Math.round(88 * scale), Math.round(27 * scale), rgba('#d9b76d', 130));
    box(970, 495, 110, 17, C[16]);
    box(965, 512, 122, 34, C[13]);
    box(978, 522, 96, 14, C[1]);
    label(image, X(980), Y(548), 'OUT', 86, C[34]);
    // Receiver work light and its small pool of warmth.
    box(1012, 357, 35, 17, C[33]);
    rect(image, X(1017), Y(374), Math.round(25 * scale), Math.round(4 * scale), C[35]);
    for (let ray = 0; ray < 4; ray++) line(image, X(1018 + ray * 7), Y(381), X(1010 + ray * 11), Y(399), rgba('#f8d78c', 40), 2);

    // Riveted steel supports, seam lines and small service details.
    for (let x = 205; x < 982; x += 39) { bolt(image, X(x), Y(579), 3); }
    for (let y = 248; y < 520; y += 28) { seam(image, X(430), Y(y), 3, 18, true); seam(image, X(783), Y(y), 3, 18, true); }
    box(445, 526, 85, 31, C[13]);
    for (let switchIndex = 0; switchIndex < 4; switchIndex++) {
      box(454 + switchIndex * 17, 534, 10, 11, switchIndex === 0 ? C[20] : C[16]);
      rect(image, X(457 + switchIndex * 17), Y(536), Math.round(4 * scale), 3, switchIndex === 0 ? C[24] : C[9]);
    }
    label(image, X(610), Y(515), 'JAE', 84, C[34]);
    label(image, X(457), Y(252), '07', 43, C[9]);
    // An actual dangling cable loom with slack, ties and separate insulated runs.
    for (let cable = 0; cable < 4; cable++) {
      const x = 356 + cable * 9;
      line(image, X(x), Y(349), X(x + 8), Y(498), C[1], 4);
      line(image, X(x + 8), Y(498), X(x + 18), Y(553), cable % 2 ? C[33] : C[20], 3);
      line(image, X(x + 18), Y(553), X(x + 44), Y(565), C[8], 2);
    }
    for (let tie = 0; tie < 4; tie++) rect(image, X(357), Y(384 + tie * 33), 12, 4, C[9]);
    // Wear follows edges and working areas rather than uniform random speckles.
    for (let index = 0; index < 165; index++) {
      const x = 425 + random() * 350, y = 238 + random() * 278;
      if (random() > .5) rect(image, X(x), Y(y), 1 + random() * 4, 1, rgba(index % 3 ? '#8c9a87' : '#0c1b22', 35 + random() * 65));
    }
    for (let index = 0; index < 28; index++) {
      const x = 435 + random() * 340;
      rect(image, X(x), Y(510), 1, 4 + random() * 19, rgba('#091820', 45 + random() * 55));
    }
    // Safety markings, access plates and drain bolts at the base.
    for (let x = 290; x < 900; x += 116) {
      panel(image, X(x), Y(625), 76, 21, C[13], C[7]);
      for (let boltX = 0; boltX < 4; boltX++) bolt(image, X(x + 9 + boltX * 18), Y(633), 2);
    }
    // Pixel steam and dust are drawn dynamically by the scene, not frozen into the plate.
    return image;
  }

  const desktop = engine(1200, 760, false), portrait = engine(720, 900, true);
  return { desktop, portrait };
}
