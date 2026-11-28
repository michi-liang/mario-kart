import { trackList, tracks } from './track.js';
import {
  advanceBullet, advanceGlider, advanceHoverEntry, advanceProgress, catchUpFactor, countdownSeconds, grassSpeedFactor,
  hitSpinPillar, hitWall, hoverBoostColor, hoverHopSeconds, hoverSpinSeconds, kartScale, launchBoostColor, launchFromGrid,
  pillarBoostColor,
  offCourse, recoveryPose, resetProgress, roadTopSpeed,
  trickBoostColor, trickBoostSpeed, trickSpinSeconds,
  resolveKartCollisions, standings, updateWrongWay, wallClearance,
} from './race.js';
import { headDetails, mix, playerColors, roster } from './roster.js';
import { box, buildScene } from './scenery.js';
import { botControls, botPace, useBotItem } from './bots.js';
import { createRaceAudio } from './audio.js';
import { createDepthLayer } from './depth.js';
import { chassis, glider as gliderModel, tire } from './kart-model.js';
import {
  buildLevels, buildParts, buildStats, cornerSpeedFactor, engineAcceleration, kartParts, partLabels,
  statLabels, statRanges, steeringRate,
} from './kart-parts.js';
import {
  bananaSpinTime, bulletScale, bulletTopSpeed, coinLimit, coinTossSeconds, createTrackItems, goldenMushroomColor, goldenMushroomSeconds,
  eightItems, incomingThreat, itemInfo, mushroomColor, mushroomTopSpeed, orbitOffset,
} from './track-items.js';

const select = id => document.getElementById(id);
const views = select('views');
const intro = select('race-intro');
const introCanvas = intro.querySelector('canvas');
const introView = { canvas: introCanvas, context: introCanvas.getContext('2d', { alpha: false }) };
const introTitle = select('intro-title');
const countdownLabel = select('race-countdown');
const mapCars = select('map-cars');
const mapPickups = select('map-pickups');
const courseFilm = select('course-film');
const filmContext = courseFilm.getContext('2d', { alpha: false });
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const ranking = select('standings');
const fullscreenButton = select('fullscreen');
const layout = document.querySelector('.layout');
const screens = { menu: select('menu'), pairing: select('pairing'), 'track-selection': select('track-selection'),
  selection: select('selection'), garage: select('kart-garage'), racing: select('race'), results: select('results') };
const resultsContinue = select('results-continue');
const screenFade = select('screen-fade');
const seats = select('seats');
const chooseTrackButton = select('continue-to-tracks');
const startButton = select('start');
const garageButton = select('continue-to-garage');
const kartBuilds = select('kart-builds');
const buildCards = new Map();
const status = document.querySelector('#phone-status');
const link = document.querySelector('#pair-link');
const qr = document.querySelector('#qr');
const note = document.querySelector('#pair-note');
const copy = document.querySelector('#copy');
const trackLabel = select('track-name');
const trackPicker = select('track-picker');
const audio = createRaceAudio();
const audioSettings = select('audio-settings');
const settingsKey = 'pocket-circuit.volume';
const volume = { music: 70, effects: 85 };
try {
  const saved = JSON.parse(localStorage.getItem(settingsKey));
  for (const channel of Object.keys(volume)) {
    if (Number.isFinite(saved?.[channel])) volume[channel] = Math.max(0, Math.min(100, saved[channel]));
  }
} catch {
  // The in-memory controls still work when storage is disabled.
}
for (const channel of Object.keys(volume)) {
  const slider = select(channel + '-level');
  const output = select(channel + '-value');
  slider.value = volume[channel];
  output.value = slider.value + '%';
  slider.addEventListener('input', () => {
    volume[channel] = Number(slider.value);
    output.value = slider.value + '%';
    audio.setLevels(volume);
    try { localStorage.setItem(settingsKey, JSON.stringify(volume)); } catch {}
  });
  if (channel === 'effects') slider.addEventListener('change', () => audio.cue('ready'));
}
audio.setLevels(volume);
document.addEventListener('pointerdown', () => audio.unlock(), { once: true });
document.addEventListener('keydown', () => audio.unlock(), { once: true });
select('settings').addEventListener('click', () => {
  audio.unlock();
  keys.clear();
  audioSettings.showModal();
});

const tau = 2 * Math.PI;
const driftTopSpeed = 24;
const flyoverSeconds = 3.6;
const gridSeconds = 2.1;
const countdownStart = flyoverSeconds + gridSeconds;
const raceStart = countdownStart + countdownSeconds;
const itemChoices = Object.values(itemInfo);
const rainbowColors = ['#ff637d', '#ffd454', '#a7f565', '#64edff', '#9c9cff', '#f795ff'];
const rainbowPaint = Array.from({ length: 24 }, (_, i) => {
  const start = Math.floor(i / 4);
  return mix(rainbowColors[start], rainbowColors[(start + 1) % rainbowColors.length], (i % 4) / 4);
});
const coinIcon = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="#ffcf4f" stroke="#fff1a7" stroke-width="3"/><circle cx="20" cy="20" r="11.5" fill="#d88a23"/><path d="M17 13h6v14h-6z" fill="#fff198"/></svg>';
const mushroomIcon = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M14 23h12l3 9q-9 7-18 0Z" fill="#ffdfa8"/><path d="M4 21c0-9 7-16 16-16s16 7 16 16q-16 9-32 0Z" fill="#f24f65" stroke="#862839" stroke-width="2"/><circle cx="20" cy="13" r="5" fill="#fff6de"/><circle cx="10" cy="20" r="2.8" fill="#fff6de"/><circle cx="30" cy="20" r="2.8" fill="#fff6de"/></svg>';
const shockIcon = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M23 2L7 23h12l-2 15 16-22H22z" fill="#fcff9a" stroke="#8e64ff" stroke-width="2"/></svg>';
const squidIcon = '<svg viewBox="0 0 90 102" aria-hidden="true"><path d="M45 5c-5 0-28 21-34 39-5 15 7 21 14 18l-4 22q-1 10 7 4l8-14-1 19q2 10 9 2l3-14 6 14q8 9 10-2l-2-20 9 13q8 7 9-2l-7-22c9 1 17-5 10-20C73 22 52 5 45 5Z" fill="#fff8f2" stroke="#b0b7e1" stroke-width="3"/><path d="M25 48q8-13 20-2 13-10 22 3l-5 12q-9 6-17-2-8 8-17 2Z" fill="#344059"/><circle cx="36" cy="51" r="4" fill="#69efef"/><circle cx="55" cy="51" r="4" fill="#69efef"/><circle cx="45" cy="68" r="3" fill="#d4b0ed"/></svg>';
const speedLines = '<svg viewBox="0 0 160 90" preserveAspectRatio="none"><path d="M1 10l18 8M0 29l11 3M0 54l17-2M5 80l17-8M33 89l9-8M68 0l2 7M122 0l-8 9M158 15l-18 6M159 39l-10 1M160 64l-17-4M149 85l-20-9M105 89l-5-7"/></svg>';
const powerIcons = {
  ghost: '<path fill="#d5b6ff" stroke="#64548e" stroke-width="3" d="M11 55V29a21 21 0 1 1 42 0v26l-9-7-6 8-6-8-6 8-7-8Z"/><path fill="#211c35" d="M20 27a4 5 0 1 0 8 0 4 5 0 1 0-8 0m16 0a4 5 0 1 0 8 0 4 5 0 1 0-8 0m-9 11c4-4 7-4 10 0 2 4-12 4-10 0Z"/>',
  plant: '<path fill="#58a74a" d="M26 61c2-12 5-21 7-32h7l-4 32Z"/><path fill="#75d66b" d="M32 55C13 59 7 51 5 42c15-2 26 3 27 13Z"/><path fill="#a6486a" stroke="#6b3659" stroke-width="3" d="M9 26C14 6 39 1 54 15l-12 9-6 3 9 3 13 4C48 51 17 47 9 26Z"/><path fill="#fff2d7" d="m42 24 12-7-2 10-10 2 11 4-8 5Z"/><circle cx="23" cy="21" r="4" fill="#ffe992"/>',
  banana: '<g stroke="#aa6228" stroke-width="2" stroke-linejoin="round"><path fill="#e9982c" d="M29 28C23 39 17 43 4 45c6 5 16 7 26-1l4-9Z"/><path fill="#ffe46a" d="M33 30c9 10 16 12 27 9-2 8-11 13-21 8l-8-8Z"/><path fill="#ffc53b" d="M33 10c-9 5-11 17-8 26 3 8 1 15-5 21 10 1 18-6 20-15 2-11-8-16-2-30Z"/><path fill="#744529" d="m32 10 2-6 6 3-2 6Z"/></g><path d="M28 45c5-8 2-12 1-18" fill="none" stroke="#fff3a6" stroke-width="3" stroke-linecap="round"/>',
  gold: '<path fill="#fff1aa" d="M17 33h30v13a15 15 0 0 1-30 0Z"/><path fill="#f6a51b" stroke="#ffdc59" stroke-width="3" d="M6 32a26 26 0 0 1 52 0c0 13-52 13-52 0Z"/><path fill="#fff1aa" d="m32 12 3 6 7 1-5 4 1 7-6-3-6 3 1-7-5-4 7-1Z"/><path stroke="#5b371b" stroke-width="3" stroke-linecap="round" d="M27 45v4m10-4v4"/>',
  bullet: '<path fill="#eb8145" d="m17 45-9 10 1-14-6-4 14-3Z"/><path fill="#445476" stroke="#adc5e9" stroke-width="2" d="M14 21h25c10 0 18 6 21 11-3 5-11 11-21 11H14Z"/><path fill="#82e6fd" d="M37 26h12l5 6-5 3H37Z"/><path stroke="#e9b566" stroke-width="3" d="M21 21v22"/>',
  star: '<path d="m32 5 8 17 19 3-13 14 3 19-17-8-17 8 3-19L5 25l19-3Z" fill="#ffed71" stroke="#fff7cb" stroke-width="2"/><path d="m9 27 15-3 8-17v23L19 40Z" fill="#ff8fba"/><path d="m32 30 8-6 16 3-13 12 3 16-14-7Z" fill="#6deaff"/><path d="M27 32v7m10-7v7" stroke="#47305e" stroke-width="3" stroke-linecap="round"/>',
};
const inkSplash = `<svg viewBox="0 0 160 100" aria-hidden="true">
  <g fill="#120c22" stroke="#342446" stroke-width="1">
    <path d="M23 45C13 34 28 29 39 33C52 39 45 18 57 16C68 14 66 34 76 30C86 26 87 8 97 13C107 19 96 31 108 33C117 35 128 21 136 28C142 37 124 42 130 48C136 55 149 52 146 63C141 72 124 60 117 65C110 70 125 81 113 86C102 91 100 73 89 75C78 76 83 92 73 90C64 89 68 74 58 76C47 79 41 91 33 84C27 77 41 70 37 63C32 56 12 62 12 54C12 49 21 49 23 45Z"/>
    <ellipse cx="25" cy="23" rx="4.2" ry="3.5"/><ellipse cx="127" cy="16" rx="3.2" ry="2.4"/>
    <ellipse cx="142" cy="82" rx="4" ry="3"/><ellipse cx="19" cy="74" rx="3" ry="4"/>
  </g>
</svg>`;
const boomBoxIcon = `<svg viewBox="0 0 64 64" aria-hidden="true">
  <g stroke="#522026" stroke-width="2" stroke-linejoin="round">
    <path fill="#ff8870" d="M8 18 43 10l13 8-34 9Z"/>
    <path fill="#ab242a" d="m8 18 14 9v31L8 46Z"/>
    <path fill="#ef3c38" d="m22 27 34-9v31l-34 9Z"/>
    <ellipse cx="39" cy="37" rx="11" ry="12" fill="#ffda4f" transform="rotate(16 39 37)"/>
    <ellipse cx="39" cy="37" rx="5.5" ry="6.5" fill="#986023" transform="rotate(16 39 37)"/>
    <path fill="#fff092" stroke="none" d="m14 27 4 3v4l-4-3Z"/>
  </g></svg>`;
const shellIcon = '<svg viewBox="0 0 64 64" aria-hidden="true"><path fill="#f3e7d1" d="M4 43c0-7 56-7 56 0v6c0 9-56 9-56 0Z"/><path fill="currentColor" stroke="#ffffff66" stroke-width="2" d="M7 42c0-17 12-30 25-30s25 13 25 30c-8 9-42 9-50 0Z"/><path fill="none" stroke="#19253699" stroke-width="3" d="m32 12-10 14 5 12h10l5-12Zm-10 14L11 30m31-4 11 4M27 38l-8 8m18-8 8 8"/></svg>';
const turboStages = [
  { color: '#5deaff', spark: '#22c7ff', shade: '#0877ee', label: 'MINI TURBO' },
  { color: '#ffbd59', spark: '#ff9e16', shade: '#ed520d', label: 'SUPER TURBO' },
  { color: '#e999ff', spark: '#d447ff', shade: '#9619ed', label: 'ULTRA TURBO' },
];
const chase = {
  fieldOfView: 48,
  speedWidening: 9,
  distance: 7.6,
  speedPullback: 1.35,
  height: 3.9,
  targetHeight: 1.32,
  lookAhead: 1.25,
};
const keys = new Set();
let room = { phase: 'menu', mode: 'test', round: 0, players: [], soloPick: 0, track: 'coast' };
let cars = [];
let elapsed = 0;
let rosterSignature = '';
let recoveryReport = '';
let reportingRecovery = false;
let recoveryRetryAt = 0;
let drawnRound = -1;
let hostRequest = false;
let kartRequests = Promise.resolve();
let live = true;
let lastFrame = performance.now();
let pendingTime = 0;
let showResultsAt = Infinity;
let introCuePlayed = false;
let track = tracks.coast;
const scenes = new Map([[track.id, buildScene(track)]]);
let scene = scenes.get(track.id);
let trackItems = createTrackItems(track);
let filmSize = '';
let pickupMarkers = '';
let lastFilmDraw = -Infinity;
let width, height, focal, ctx;

function fullscreenState() {
  fullscreenButton.textContent = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen';
  fullscreenButton.setAttribute('aria-pressed', String(!!document.fullscreenElement));
}
fullscreenButton.hidden = !document.documentElement.requestFullscreen;
fullscreenButton.addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    fullscreenButton.textContent = 'Fullscreen unavailable';
  }
});
document.addEventListener('fullscreenchange', fullscreenState);

function reset(car, index) {
  const column = index % 6;
  const row = track.startIndex - Math.floor(index / 6) * 4;
  const [gridX, , gridZ] = track.coursePoint(row, cars.length > 1 ? (column - 2.5) * 2.75 : 0);
  const [aheadX, , aheadZ] = track.coursePoint(row + 1);
  const [centerX, , centerZ] = track.coursePoint(row);
  const yaw = Math.atan2(aheadX - centerX, aheadZ - centerZ);
  const stagger = cars.length > 1 ? (2.5 - column) * 0.86 : 0;
  const x = gridX + Math.sin(yaw) * stagger;
  const z = gridZ + Math.cos(yaw) * stagger;
  Object.assign(car, {
    x, z, yaw, startPose: { x, z, yaw }, speed: 0, steering: 0, slip: 0, driftDirection: 0, charge: 0,
    gridSide: index % 2 ? -1 : 1,
    launchHold: 0, launchResult: '',
    inkAt: 0, inkUntil: 0, shockUntil: 0, shockCount: 0, coins: 0, coinCount: 0,
    coinTossAt: -Infinity, coinPayoutAt: 0, coinSpill: null,
    plantUntil: 0, nextChompAt: 0, chompAt: -Infinity,
    boostTime: 0, boostColor: '', boostCount: 0, spinTime: 0, hoverSpin: 0, hoverSpinDirection: 1,
    power: null, powerTime: 0, goldUntil: 0,
    flight: null, glider: 0, landingSquash: 0, wheelFold: 0,
    trickBuffer: 0, trickCount: 0, trickQueued: false, lastBrakeTap: car.controls.brakeTap ?? 0,
    hoverHop: 0, hoverEntered: false,
    effectTime: 0, wheelTravel: 0, surface: 'ON TRACK', surfaceColor: '',
    boostPadAt: -1,
    jumpPadAt: -1, jumpTime: 0, jumpHeight: 0,
    pillarCooldown: 0,
    bumpX: 0, bumpZ: 0, roadRoute: null, passCooldown: 0, trickFlashAt: -Infinity,
    inventoryItems: [], itemBoxCount: 0, itemReadyCount: 0, itemUseCount: 0, itemBox: null,
    nextItemUse: 0, boomerangOut: false, botNextUse: 0,
    fireQueued: false, lastShellShot: car.controls.shellShot ?? 0, wallContact: false,
    canReset: false, resetQueued: false, resetCooldown: 0, lastReset: car.controls.resetRequest ?? 0,
  });
  Object.assign(car.camera, { x, z, flightHeight: null, view: null, yaw: car.yaw, speed: 0, finishZoom: 0 });
  resetProgress(car);
  advanceProgress(track, car, x, z, 0, 0);
}

function seatColor(player) {
  return player.bot ? mix(roster[player.character].kart, '#ffffff', 0.32) : playerColors[player.number - 1];
}

function createViews(players) {
  introCuePlayed = false;
  elapsed = 0;
  pendingTime = 0;
  showResultsAt = Infinity;
  trackItems = createTrackItems(track);
  pickupMarkers = '';
  mapPickups.replaceChildren();
  views.replaceChildren();
  mapCars.replaceChildren();
  views.hidden = true;
  intro.hidden = false;
  introTitle.textContent = track.name;
  countdownLabel.textContent = '';
  const viewCount = room.mode === 'play' ? 4 : 1;
  views.dataset.count = viewCount;
  cars = players.map(player => {
    const parts = buildParts(player.build);
    const car = { ...player, parts, stats: buildStats(parts), camera: {}, controls: player, audioState: {} };
    const marker = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const circle = document.createElementNS(marker.namespaceURI, 'circle');
    circle.setAttribute('r', player.bot ? '2.7' : '4.1');
    circle.setAttribute('fill', seatColor(player));
    const text = document.createElementNS(marker.namespaceURI, 'text');
    text.textContent = player.number;
    marker.append(circle);
    if (!player.bot) marker.append(text);
    mapCars.append(marker);
    car.marker = marker;
    if (viewCount === 4 ? player.number > 4 : player.bot) return car;
    const panel = document.createElement('article');
    panel.className = 'viewport';
    panel.style.order = player.number;
    panel.style.setProperty('--seat', seatColor(player));
    const driverLabel = player.bot ? 'CPU ' + player.number : 'P' + player.number;
    panel.innerHTML = `
      <canvas aria-label="Chase camera for ${driverLabel}"></canvas>
      <div class="speed-lines" aria-hidden="true" hidden>${speedLines}</div>
      <div class="squid-warning" aria-hidden="true" hidden>${squidIcon}</div>
      <div class="ink-splash" aria-hidden="true" hidden>${inkSplash}</div>
      <div class="view-label"><strong>${driverLabel}</strong> ${roster[player.character].short}</div>
      <div class="wrong-way" role="status" hidden>Wrong Way</div>
      <div class="rear-warning" role="status" hidden><span aria-hidden="true"></span><strong></strong></div>
      <div class="launch-feedback" hidden></div>
      <div class="inventory" role="group" aria-label="Inventory">
        <div class="item-slot" role="img" aria-label="Empty active slot"></div>
        <div class="item-slot" role="img" aria-label="Empty reserve slot"></div>
      </div>
      <div class="race-label"><strong></strong></div>
      <div class="race-progress"><div class="coin-counter">${coinIcon}<strong>0</strong><span>/10</span></div><span class="lap-counter"></span></div>
      ${room.mode === 'test' ? '<div class="speed"><strong>0</strong><span>KM/H</span></div>' : ''}
      ${room.mode === 'play' ? '' : '<div class="surface">ON TRACK</div>'}
      ${player.bot ? '' : '<button class="kart-recovery primary" type="button" hidden>Reset kart</button>'}`;
    views.append(panel);
    car.canvas = panel.querySelector('canvas');
    car.context = car.canvas.getContext('2d', { alpha: false });
    car.inkLayer = panel.querySelector('.ink-splash');
    car.squidLayer = panel.querySelector('.squid-warning');
    car.fastLayer = panel.querySelector('.speed-lines');
    car.coinLabel = panel.querySelector('.coin-counter strong');
    car.speedLabel = panel.querySelector('.speed strong');
    car.surfaceLabel = panel.querySelector('.surface');
    car.driverLabel = panel.querySelector('.view-label strong');
    car.launchLabel = panel.querySelector('.launch-feedback');
    car.placeLabel = panel.querySelector('.race-label strong');
    car.lapLabel = panel.querySelector('.lap-counter');
    car.inventorySlots = panel.querySelectorAll('.item-slot');
    car.wrongWayLabel = panel.querySelector('.wrong-way');
    car.rearWarning = panel.querySelector('.rear-warning');
    car.resetButton = panel.querySelector('.kart-recovery');
    car.resetButton?.addEventListener('click', () => { car.resetQueued = true; });
    return car;
  });
  const startingGrid = [...cars.filter(car => car.bot), ...cars.filter(car => !car.bot)];
  startingGrid.forEach(reset);
}
function coursePath(item) {
  if (item.routes) {
    return item.routes.map(route => route.samples.filter((_, i) => !(i % 5) || i === route.samples.length - 1)
      .map(([x, z], i) => (i ? 'L' : 'M') + item.mapPoint(x, z).map(value => value.toFixed(1)).join(' ')).join(' ')).join(' ');
  }
  const route = item.oneWay ? item.centerline.slice(0, item.finish + 1) : item.centerline;
  return route.map(([x, , z], i) =>
    (i ? 'L' : 'M') + item.mapPoint(x, z).map(value => value.toFixed(1)).join(' ')).join(' ') +
    (item.oneWay ? '' : ' Z');
}
function drawMap() {
  const course = select('map-course');
  course.setAttribute('d', coursePath(track));
  course.classList.toggle('point-to-point', Boolean(track.routes));
  const endpoints = select('map-endpoints');
  endpoints.replaceChildren();
  if (track.routes) {
    for (const [index, color, label] of [[track.startIndex, '#4eeaff', 'Start'], [track.finish, '#ffd279', 'Finish']]) {
      const [x, , z] = track.coursePoint(index);
      const [cx, cy] = track.mapPoint(x, z);
      const marker = document.createElementNS(course.namespaceURI, 'circle');
      marker.setAttribute('cx', cx);
      marker.setAttribute('cy', cy);
      marker.setAttribute('r', '2.3');
      marker.setAttribute('fill', color);
      marker.setAttribute('aria-label', label);
      endpoints.append(marker);
    }
  }
  select('map-walls').setAttribute('d', track.wallSegments.map(segment =>
    segment.map(([x, z], i) => (i ? 'L' : 'M') + track.mapPoint(x, z).map(value => value.toFixed(1)).join(' ')).join(' ')).join(' '));
}
drawMap();

function sceneFor(course) {
  if (!scenes.has(course.id)) scenes.set(course.id, buildScene(course));
  return scenes.get(course.id);
}

// Swap the course and minimap when the host picks a track.
function useTrack(id) {
  const next = tracks[id] ?? tracks.coast;
  if (next === track) return;
  track = next;
  scene = sceneFor(track);
  trackLabel.textContent = track.name.toUpperCase();
  drawMap();
  lastFilmDraw = -Infinity;
  filmSize = '';
}
const driveKeys = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowleft', 'arrowdown', 'arrowright', 'shift', 'e']);
window.addEventListener('keydown', event => {
  const key = event.key.toLowerCase();
  if (audioSettings.open || room.phase !== 'racing' || !driveKeys.has(key) ||
      event.ctrlKey || event.metaKey || event.altKey) return;
  event.preventDefault();
  if (key === 'e') {
    const driver = cars.find(car => !car.bot && (car.keyboard || car.number === 1));
    if (driver && !event.repeat) driver.fireQueued = true;
    return;
  }
  if (!event.repeat && (key === 'shift' || key === 's' || key === 'arrowdown')) {
    const driver = cars.find(car => !car.bot && (car.keyboard || car.number === 1));
    if (driver) driver.trickQueued = true;
  }
  keys.add(key);
});
window.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());

async function host(action, extra = {}) {
  if (hostRequest) return;
  hostRequest = true;
  try {
    const response = await fetch('/room', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...extra }) });
    updateRoom(await response.json());
    return response.ok;
  } catch {
    status.lastElementChild.textContent = 'Display disconnected';
  } finally {
    hostRequest = false;
  }
}
resultsContinue.addEventListener('click', async () => {
  if (resultsContinue.disabled || room.phase !== 'results') return;
  resultsContinue.disabled = true;
  const duration = reduceMotion.matches ? 0 : 380;
  screenFade.hidden = false;
  await screenFade.animate([{ opacity: 0 }, { opacity: 1 }], { duration, fill: 'forwards' }).finished;
  await host('next-track', { raceRound: room.round });
  await screenFade.animate([{ opacity: 1 }, { opacity: 0 }], { duration, fill: 'forwards' }).finished;
  screenFade.hidden = true;
  for (const animation of screenFade.getAnimations()) animation.cancel();
  resultsContinue.disabled = false;
});
for (const [button, action] of [['single-mode', 'single'], ['test-mode', 'test'], ['play-mode', 'play'], ['back', 'menu'],
  ['continue-to-tracks', 'choose-track'], ['continue-to-drivers', 'continue'],
  ['back-to-tracks', 'back-to-tracks'], ['continue-to-garage', 'choose-kart'],
  ['back-to-drivers', 'back-to-drivers'], ['start', 'start']]) {
  select(button).addEventListener('click', () => {
    if (action === 'start') {
      audio.unlock();
      if (room.track === 'summit') audio.preloadSummit();
      kartRequests.then(() => host(action));
    } else {
      host(action);
    }
  });
}

const characterCards = roster.map((driver, index) => {
  const button = document.createElement('button');
  button.className = 'character';
  button.type = 'button';
  button.title = `${driver.name} · ${driver.company}`;
  button.innerHTML = `${avatar(driver)}<strong>${driver.name}</strong><em class="company">${driver.company}</em><span class="pick-markers"></span>`;
  button.addEventListener('click', () => {
    if (!room.players.some(player => player.connected)) host('pick', { character: index });
  });
  select('roster').append(button);
  return button;
});

const trackCards = new Map(trackList.map(item => {
  const button = document.createElement('button');
  button.className = 'track-card';
  button.type = 'button';
  button.setAttribute('role', 'radio');
  button.innerHTML = `<svg viewBox="0 0 120 100" aria-hidden="true"><path d="${coursePath(item)}"/></svg>` +
    `<span><strong>${item.name}</strong><em>${item.tagline}</em>` +
    `<small>${Math.round(item.courseLength)} m ${item.oneWay ? 'point-to-point run' : 'per lap · ' + item.laps + ' laps'}</small></span>`;
  button.addEventListener('click', () => host('track', { track: item.id }));
  trackPicker.append(button);
  return [item.id, button];
}));

function updateLobby() {
  const players = room.players.filter(player => player.connected);
  const signature = JSON.stringify([room.phase, room.mode, room.soloPick, room.soloBuild, room.track, players]);
  if (signature === rosterSignature) return;
  rosterSignature = signature;
  if (room.phase === 'pairing') {
    const capacity = room.mode === 'play' ? 4 : 1;
    status.classList.toggle('connected', players.length > 0);
    status.lastElementChild.textContent = `${players.length} / ${capacity} phones joined`;
    seats.dataset.count = capacity;
    seats.replaceChildren(...Array.from({ length: capacity }, (_, index) => {
      const player = capacity === 4 ? players.find(seat => seat.number === index + 1) : players[0];
      const tile = document.createElement('div');
      tile.className = 'join-seat';
      if (!player) {
        tile.textContent = capacity === 4 ? `P${index + 1} · Open` : 'Waiting for a phone';
        return tile;
      }
      tile.style.setProperty('--seat', seatColor(player));
      const label = document.createElement('strong');
      label.textContent = 'Player ' + player.number;
      tile.append(label);
      return tile;
    }));
    chooseTrackButton.disabled = capacity === 4 && players.length === 0;
  }
  if (room.phase === 'track-selection') {
    for (const [id, button] of trackCards) {
      button.classList.toggle('selected', id === room.track);
      button.setAttribute('aria-checked', String(id === room.track));
    }
  }
  if (room.phase === 'garage') {
    updateGarage(players);
    return;
  }
  if (room.phase !== 'selection') return;
  const picks = players.length ? players : [{ number: 1, character: room.soloPick, ready: true }];
  for (const [index, button] of characterCards.entries()) {
    const selected = picks.filter(player => player.character === index);
    button.setAttribute('aria-disabled', String(players.length > 0));
    button.querySelector('.pick-markers').replaceChildren(...selected.map(player => seatBadge(player, true)));
    button.classList.toggle('selected', selected.length > 0);
    if (selected.length) {
      const colors = selected.map(player => playerColors[player.number - 1]);
      button.style.borderColor = colors[0];
      button.style.boxShadow = colors.map((color, i) => `0 0 0 ${(i + 1) * 2}px ${color}`).join(',');
    } else {
      button.style.borderColor = '';
      button.style.boxShadow = '';
    }
  }
  garageButton.disabled = (room.mode === 'play' && !players.length) || players.some(player => !player.ready);
  select('lobby-help').textContent = players.length
    ? 'Use the arrows on your phone, then confirm your driver.' : 'Select a driver to race with the keyboard.';
}

function updateGarage(players) {
  const keyboard = room.garageKeyboard;
  const builds = keyboard ? [{ number: 1, character: room.soloPick, build: room.soloBuild, keyboard: true }] : players;
  startButton.disabled = (!keyboard && !players.length) || players.some(player => !player.ready);
  select('kart-help').textContent = keyboard ? 'Choose a body, wheels, and glider.' : players.length
    ? 'Use the phone arrows to choose parts, then tap Ready.' : 'Waiting for a player to reconnect.';
  kartBuilds.dataset.count = room.mode === 'play' ? '4' : '1';
  const active = new Set();
  for (const player of builds) {
    const key = player.keyboard ? 'keyboard' : player.number;
    active.add(key);
    let card = buildCards.get(key);
    if (!card) {
      card = document.createElement('article');
      card.className = 'kart-build';
      card.style.setProperty('--seat', playerColors[player.number - 1]);
      card.dataset.player = player.number;
      card.innerHTML = '<header><strong></strong></header><div class="kart-part-list"></div>' +
        '<div class="kart-preview"><canvas width="440" height="245" role="img"></canvas><dl class="kart-stats"></dl></div>' +
        '<div class="kart-ready" hidden>Ready</div>';
      const list = card.querySelector('.kart-part-list');
      for (const [slot, choices] of Object.entries(kartParts)) {
        const row = document.createElement('div');
        const previous = player.keyboard ? `<button type="button" data-dir="-1" aria-label="Previous ${partLabels[slot]}">▲</button>` : '';
        const next = player.keyboard ? `<button type="button" data-dir="1" aria-label="Next ${partLabels[slot]}">▼</button>` : '';
        row.className = 'kart-reel';
        row.innerHTML = `<span class="kart-reel-label">${partLabels[slot]}</span>` +
          `<div class="kart-reel-track">${previous}<span></span><strong></strong><span></span>${next}</div>`;
        row.dataset.slot = slot;
        for (const button of row.querySelectorAll('button')) {
          button.addEventListener('click', () => {
            const direction = Number(button.dataset.dir);
            kartRequests = kartRequests.then(() => {
              const index = choices.findIndex(option => option.id === room.soloBuild[slot]);
              return host('kart-part', { slot, part: choices[(index + direction + choices.length) % choices.length].id });
            });
          });
        }
        list.append(row);
      }
      buildCards.set(key, card);
      kartBuilds.append(card);
    }
    card.querySelector('header strong').textContent = `P${player.number} · ${roster[player.character].name}`;
    card.querySelector('.kart-ready').hidden = !player.ready;
    const activeSlot = Object.keys(kartParts)[player.kartStep];
    const parts = buildParts(player.build);
    for (const row of card.querySelectorAll('[data-slot]')) {
      const { slot } = row.dataset;
      const part = parts[slot];
      row.title = part.detail;
      row.classList.toggle('active', slot === activeSlot);
      const choices = kartParts[slot];
      const index = choices.indexOf(part);
      const [before, current, after] = row.querySelectorAll('.kart-reel-track span, .kart-reel-track strong');
      setText(before, choices[(index + choices.length - 1) % choices.length].name);
      if (current.textContent && current.textContent !== part.name && !reduceMotion.matches) {
        const incoming = current.textContent === choices[(index + 1) % choices.length].name ? '-42%' : '42%';
        current.animate([{ opacity: 0, transform: `translateY(${incoming})` }, { opacity: 1, transform: 'none' }], 140);
      }
      setText(current, part.name);
      setText(after, choices[(index + 1) % choices.length].name);
    }
    const modelKey = JSON.stringify([player.character, player.build]);
    if (card.dataset.model === modelKey) continue;
    card.dataset.model = modelKey;
    const stats = buildLevels(parts);
    card.querySelector('dl').innerHTML = Object.entries(statLabels).map(([stat, label]) => {
      const [min, max] = statRanges[stat];
      const progress = (stats[stat] - min) / (max - min);
      const segments = Array.from({ length: 7 }, (_, i) =>
        `<i style="--fill:${Math.max(0, Math.min(1, progress * 7 - i)) * 100}%"></i>`).join('');
      return `<div><dt>${label}</dt><dd role="meter" aria-label="${label}" aria-valuemin="${min}" aria-valuemax="${max}" aria-valuenow="${stats[stat]}">${segments}</dd></div>`;
    }).join('');
    const canvas = card.querySelector('canvas');
    canvas.setAttribute('aria-label', Object.values(parts).map(part => part.name).join(', '));
    previewKart(canvas, player.character, parts);
  }
  for (const [key, card] of buildCards) {
    if (active.has(key)) continue;
    card.remove();
    buildCards.delete(key);
  }
}

function seatBadge(player, showReady = false) {
  const badge = document.createElement('span');
  badge.className = 'seat-badge';
  badge.style.setProperty('--seat', seatColor(player));
  badge.textContent = `${player.bot ? '#' : 'P'}${player.number}${showReady && player.ready ? ' ✓' : ''}`;
  return badge;
}

function showResults() {
  const order = [...room.players].sort((a, b) => a.finishTime - b.finishTime || a.number - b.number);
  select('results-track').textContent = track.name;
  select('results-order').replaceChildren(...order.map((player, index) => {
    const driver = roster[player.character];
    const row = document.createElement('li');
    const displayName = document.createElement('strong');
    displayName.textContent = driver.name;
    if (!player.bot) displayName.append(seatBadge(player));
    const time = document.createElement('span');
    time.className = 'results-time';
    const seconds = Math.floor(player.finishTime / 1000);
    time.textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') +
      '.' + String(player.finishTime % 1000).padStart(3, '0');
    const place = document.createElement('span');
    place.className = 'results-place';
    place.textContent = index + 1;
    const portrait = document.createElement('span');
    portrait.className = 'results-avatar';
    portrait.innerHTML = avatar(driver);
    row.append(place, portrait, displayName, time);
    return row;
  }));
}

function updateRoom(state) {
  if (!state?.players) return;
  const previousPhase = room.phase;
  room = state;
  live = true;
  useTrack(room.track);
  for (const [phase, element] of Object.entries(screens)) element.hidden = phase !== room.phase;
  if (room.phase !== previousPhase) {
    lastFilmDraw = -Infinity;
    document.body.classList.toggle('home', room.phase === 'menu');
    if (room.phase === 'pairing') select('pair-heading').focus();
    if (room.phase === 'track-selection') select('track-heading').focus();
    if (room.phase === 'selection') select('driver-heading').focus();
    if (room.phase === 'garage') select('kart-heading').focus();
    if (room.phase === 'results') {
      showResults();
      select('results-heading').focus();
    }
    if (room.phase !== 'menu') setText(trackLabel, track.name.toUpperCase());
  }
  select('back').hidden = room.phase === 'menu';
  select('race-info').hidden = room.phase !== 'racing';
  layout.classList.toggle('race-layout', room.phase === 'racing');
  courseFilm.hidden = room.phase === 'racing';
  if (room.phase === 'racing') {
    if (drawnRound !== room.round) {
      drawnRound = room.round;
      createViews(room.players);
    }
    for (const [index, player] of room.players.entries()) cars[index].controls = player;
  } else {
    keys.clear();
    updateLobby();
  }
}
const events = new EventSource('/events');
events.onmessage = event => updateRoom(JSON.parse(event.data));
events.onerror = () => { live = false; };

async function refreshPairing() {
  try {
    const response = await fetch('/pairing');
    if (!response.ok) throw new Error('Pairing unavailable');
    const { url, tunnelStatus, localHttps } = await response.json();
    if (link.href !== url) {
      link.href = url;
      qr.src = '/pairing.svg?v=' + encodeURIComponent(url);
    }
    const text = {
      starting: 'Starting the HTTPS link for tilt. The QR code will update.',
      ready: 'HTTPS link ready. On your phone, tap Enable tilt.',
      failed: 'HTTPS link unavailable. Tilt requires HTTPS.',
      off: localHttps ? 'Use the same Wi-Fi. Follow the README to trust the phone certificate before scanning.'
        : url.startsWith('https:')
        ? 'Use the same Wi-Fi and a phone that trusts your HTTPS certificate.'
        : 'Use the same Wi-Fi. Tilt requires an HTTPS connection.',
    }[tunnelStatus];
    if (note.textContent !== text) note.textContent = text;
  } catch {
    note.textContent = 'Waiting for the controller link.';
  }
}
refreshPairing();
setInterval(refreshPairing, 2000);
copy.addEventListener('click', async () => {
  if (!link.href) return;
  try {
    await navigator.clipboard.writeText(link.href);
    copy.textContent = 'Link copied';
  } catch {
    copy.textContent = 'Open link from the QR code';
  }
  setTimeout(() => { copy.textContent = 'Copy controller link'; }, 1600);
});

function down(...names) {
  return Number(names.some(key => keys.has(key)));
}

function turboStage(car) {
  return turboStages[car.stats.turboThresholds.findLastIndex(threshold => car.charge >= threshold)];
}

function applyRecovery(car) {
  const request = car.controls.resetRequest ?? 0;
  if (!car.resetQueued && request <= car.lastReset) return;
  car.resetQueued = false;
  car.lastReset = request;
  if (!car.canReset) return;
  putBackOnTrack(car);
}

function putBackOnTrack(car) {
  const pose = recoveryPose(track, car);
  Object.assign(car, pose, {
    speed: 0, slip: 0, steering: 0, boostTime: 0, spinTime: 0, hoverSpin: 0, driftDirection: 0,
    charge: 0, wrongWayTime: 0, wallContact: false, canReset: false, resetCooldown: 0.6,
    trickBuffer: 0, hoverHop: 0, hoverEntered: false, bumpX: 0, bumpZ: 0, roadRoute: null,
  });
  Object.assign(car.camera, pose, { speed: 0, flightHeight: null, view: null });
}

async function reportRecovery(now) {
  if (reportingRecovery || now < recoveryRetryAt) return;
  const mask = cars.reduce((bits, car) => !car.bot && !car.keyboard && car.canReset ?
    bits | (1 << (car.number - 1)) : bits, 0);
  const report = room.round + ':' + mask;
  if (report === recoveryReport) return;
  reportingRecovery = true;
  try {
    const response = await fetch('/room', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'recovery-status', raceRound: room.round, mask }) });
    if (response.ok) recoveryReport = report;
  } catch {
    recoveryRetryAt = performance.now() + 500;
  } finally {
    reportingRecovery = false;
  }
}

function cpuDriving(car) {
  return car.bot || (!car.keyboard && car.controls.connected === false);
}

function physics(car, dt, pace) {
  const previousX = car.x;
  const previousZ = car.z;
  const finished = car.finishedAt !== null;
  car.powerTime = finished ? 0 : Math.max(0, car.powerTime - dt);
  const bullet = car.powerTime > 0 && car.power === 'bullet';
  const star = car.powerTime > 0 && car.power === 'star';
  const cpu = cpuDriving(car);
  if (cpu && !finished) pace *= botPace(car.number);
  const raceTime = elapsed - raceStart;
  const inked = car.inkAt <= raceTime && car.inkUntil > raceTime;
  if (inked) pace *= 0.97;
  if (car.shockUntil > raceTime) pace *= 0.70;
  const groundSpeed = roadTopSpeed * pace * (car.stats.speed + car.coins * (0.05 / 7.75));
  const autoDrive = cpu || finished || bullet;
  const brakeTap = car.controls.brakeTap ?? 0;
  const trickTap = !autoDrive && car.spinTime <= 0 && (car.trickQueued || brakeTap > car.lastBrakeTap);
  car.trickQueued = false;
  car.lastBrakeTap = brakeTap;
  const keyboard = !autoDrive && (car.keyboard || car.number === 1);
  const keyboardSteer = keyboard ? down('d', 'arrowright') - down('a', 'arrowleft') : 0;
  const keyboardThrottle = keyboard ? down('w', 'arrowup') - down('s', 'arrowdown') : 0;
  const road = track.nearestRoad(car.x, car.z, car.roadRoute);
  const rail = track.forkRail?.(car.x, car.z, road.route);
  if (track.routes && finished && road.index >= track.finish + 16) {
    car.speed = 0;
    car.boostTime = 0;
    return;
  }
  car.resetCooldown = Math.max(0, car.resetCooldown - dt);
  const stranded = !bullet && offCourse(track, car, road, rail);
  car.canReset = stranded && !autoDrive && car.resetCooldown === 0;
  if (stranded) {
    if (autoDrive) {
      putBackOnTrack(car);
      return true;
    }
    car.speed = 0;
    car.surface = 'OFF COURSE';
    car.surfaceColor = '';
    car.wrongWayTime = 0;
    return;
  }
  const phone = autoDrive && !bullet ? botControls(track, car, road, finished ? 0.78 : pace) : car.controls;
  const spinning = car.spinTime > 0;
  const inputAvailable = autoDrive || live;
  const steer = spinning ? 0 : keyboardSteer || (inputAvailable && phone.steer) || 0;
  const canDrive = !spinning;
  const requestedThrottle = canDrive ? keyboardThrottle || (inputAvailable && phone.throttle) || 0 : 0;
  const driftButton = !spinning && keyboardThrottle === 0 && inputAvailable && phone.brake;
  const keyboardDrift = keyboard && keys.has('shift');
  const reverseFromStop = canDrive && (driftButton || keyboardDrift) && requestedThrottle === 0 && car.speed <= 0;
  const throttle = reverseFromStop ? -1 : requestedThrottle;
  const brake = driftButton;
  const { distance } = road;
  const hover = track.elevated ? track.profile(car.z, car.x, road.route, road.index).hover : 0;
  advanceHoverEntry(car, hover, dt);
  car.wheelFold += (hover - car.wheelFold) * (1 - Math.exp(-7 * dt));
  const roadWidth = track.widthAt(road.index, road.route);
  const onRoad = (rail?.distance ?? distance - roadWidth) < 0.45;
  car.driveThrottle = Math.abs(throttle);
  car.driveOffRoad = !onRoad;
  // Neon Divide's cyan lanes are fixed ground boosts. Each pad can trigger
  // once while the kart is crossing it, then is available again at the next pad.
  const pad = track.boostRows?.findIndex(row =>
    Math.abs(road.index - Math.round(track.finish * row)) < 3 && distance < roadWidth * 0.82);
  if (pad !== undefined && pad >= 0 && pad !== car.boostPadAt && !finished) {
    car.boostPadAt = pad;
    car.boostTime = Math.max(car.boostTime, 1.05);
    car.boostColor = '#57eaff';
    car.speed = Math.max(car.speed, 27);
  } else if (pad === undefined || pad < 0) {
    car.boostPadAt = -1;
  }
  const ramp = track.jumpRows?.findIndex(row =>
    Math.abs(road.index - Math.round(track.finish * row)) < 1.35 && distance < roadWidth + 0.1);
  if (ramp !== undefined && ramp >= 0 && ramp !== car.jumpPadAt && car.speed > 3 && !finished) {
    car.jumpPadAt = ramp;
    car.jumpTime = 0.82;
    car.speed = Math.max(car.speed, 22);
    car.boostTime = Math.max(car.boostTime, 0.55);
    car.boostColor = '#ff67db';
  } else if (ramp === undefined || ramp < 0) {
    car.jumpPadAt = -1;
  }
  const wasJumping = car.jumpTime > 0;
  car.jumpTime = Math.max(0, car.jumpTime - dt);
  if (track.routes && car.jumpTime > 0.58 && trickTap && raceTime - car.trickFlashAt > 0.82) {
    car.trickCount++;
    car.trickFlashAt = raceTime;
  }
  if (track.routes && wasJumping && !car.jumpTime && raceTime - car.trickFlashAt < 0.93) {
    car.boostTime = Math.max(car.boostTime, 0.9);
    car.boostColor = trickBoostColor;
    car.boostCount++;
  }
  car.jumpHeight = car.jumpTime > 0 ? Math.sin(Math.PI * (1 - car.jumpTime / 0.82)) * 4.25 : 0;
  const driftHeld = throttle > 0 && (driftButton || keyboardDrift);
  const canDrift = !bullet && !car.flight && !car.jumpTime && car.speed > groundSpeed * (car.driftDirection ? 0.50 : 0.55);
  const mushroomBoost = car.boostTime > 0 &&
    (car.boostColor === mushroomColor || car.boostColor === goldenMushroomColor);
  const trickBoost = car.boostTime > 0 && car.boostColor === trickBoostColor;
  if (car.driftDirection && (!driftHeld || !canDrift || !canDrive)) {
    const turbo = turboStage(car);
    if (!driftHeld && canDrift && onRoad && throttle > 0 && turbo && !mushroomBoost && !trickBoost) {
      car.boostTime = car.stats.turboSeconds[turboStages.indexOf(turbo)];
      car.boostColor = turbo.color;
      car.speed = Math.max(car.speed, 25);
    }
    car.driftDirection = 0;
    car.charge = 0;
  }
  if (canDrive && !car.driftDirection && driftHeld && canDrift && onRoad && Math.abs(steer) > 0.17) {
    car.driftDirection = Math.sign(steer);
    // Rotate the visual body immediately, without changing its travel heading.
    car.slip = car.driftDirection * 0.40;
  }
  const drifting = car.driftDirection !== 0;
  if (drifting) car.charge += 60 * dt * (steer * car.driftDirection >= 0.52 ? 5 : 2);
  const hoverBoost = hover >= 0.5 && car.boostColor === hoverBoostColor;
  car.boostTime = onRoad || hoverBoost || mushroomBoost ? Math.max(0, car.boostTime - dt) : 0;
  car.effectTime += dt;
  const boosting = car.boostTime > 0;
  const mushroom = boosting && mushroomBoost;
  const launchBoost = boosting && car.boostColor === launchBoostColor;
  const turboBoost = boosting && turboStages.some(stage => stage.color === car.boostColor);
  const onRoadSpeed = boosting ? (turboBoost ? groundSpeed * car.stats.turboSpeed : 31) :
    drifting ? driftTopSpeed : groundSpeed * cornerSpeedFactor(car.steering, car.stats.handling);
  const maxSpeed = mushroom ? mushroomTopSpeed : boosting && trickBoost ? trickBoostSpeed : star ? roadTopSpeed * 1.18 :
    onRoad || (hoverBoost && boosting) ? onRoadSpeed : groundSpeed * grassSpeedFactor * car.stats.traction;
  car.steering += (steer - car.steering) * (1 - Math.exp(-12 * dt));
  if (bullet) {
    advanceBullet(track, car, road, bulletTopSpeed, dt);
  } else if (car.flight) {
    // Airspeed comes from the glider, independent of the ground pedals.
    car.speed = Math.max(16, car.speed);
  } else if (brake && throttle === 0) {
    const speed = Math.max(0, Math.abs(car.speed) - 27 * dt);
    car.speed = speed === 0 ? 0 : Math.sign(car.speed) * speed;
  } else if ((mushroom || launchBoost || (boosting && trickBoost)) && throttle >= 0) {
    car.speed = Math.min(maxSpeed, car.speed + 31 * dt);
  } else if (throttle) {
    const braking = Math.sign(car.speed) !== throttle && Math.abs(car.speed) > 0.2;
    const acceleration = braking ? 24 : throttle < 0 ? 7 : boosting ? 31 :
      engineAcceleration(car.speed, maxSpeed, car.stats);
    car.speed += throttle * acceleration * dt;
  } else {
    car.speed *= Math.exp(-(onRoad || star ? 0.31 : 0.68) * dt);
    if (Math.abs(car.speed) < 0.08) car.speed = 0;
  }
  if (!bullet && !car.flight && car.speed > maxSpeed) car.speed = Math.max(maxSpeed, car.speed - (onRoad ? 34 : 15) * dt);
  car.speed = Math.max(-6, drifting && !boosting && !star
    ? Math.min(driftTopSpeed, car.speed) : car.speed);
  car.wheelTravel += car.speed * dt / kartScale;
  const grip = 1 - Math.exp(-(drifting ? 7 : 9) * dt);
  const driftSteer = car.steering * car.driftDirection;
  const slip = car.driftDirection * (0.40 + 0.14 * driftSteer);
  car.slip += (slip - car.slip) * grip;
  const steeringGrip = inked ? 0.78 : onRoad ? 1 : Math.min(1, 0.80 * car.stats.traction);
  const movingTurnRate = steeringRate(car.speed, groundSpeed, car.stats, drifting, Boolean(car.flight), steeringGrip);
  const turnRate = car.wallContact && throttle ? Math.sign(car.speed || throttle) *
    Math.max(0.85, Math.abs(movingTurnRate)) : movingTurnRate;
  const turnInput = drifting ? car.driftDirection * (0.10 + driftSteer * 1.28) : car.steering;
  car.passCooldown = Math.max(0, car.passCooldown - dt);
  const bumpDecay = bullet ? 0 : Math.exp(-7 * dt);
  car.bumpX *= bumpDecay;
  car.bumpZ *= bumpDecay;
  if (!bullet) {
    const guide = track.headingAt && road.route && hover > 0.1 && !car.jumpTime && !car.flight;
    const heading = guide ? track.headingAt(road) : 0;
    if (guide && !spinning && !drifting && Math.abs(steer) < 0.02 && Math.abs(car.speed) > 1) {
      const error = Math.atan2(Math.sin(heading - car.yaw), Math.cos(heading - car.yaw));
      if (Math.abs(error) < 1.15) car.yaw += error * (1 - Math.exp(-5 * hover * dt));
    }
    if (!spinning) car.yaw += turnInput * turnRate * (autoDrive ? 1 : 0.93) * dt;
    car.x += (Math.sin(car.yaw) * car.speed + car.bumpX) * dt;
    car.z += (Math.cos(car.yaw) * car.speed + car.bumpZ) * dt;
    if (guide) {
      const ahead = track.nearestRoad(car.x, car.z, road.route);
      if (ahead.route === road.route) {
        const turn = track.headingAt(ahead) - heading;
        car.yaw += Math.atan2(Math.sin(turn), Math.cos(turn));
      }
    }
  }
  const wallDistance = rail ? -rail.distance - 0.42 :
    (track.routes ? roadWidth - 0.42 : wallClearance) - distance;
  car.pillarCooldown = Math.max(0, car.pillarCooldown - dt);
  const pillar = !bullet && !finished && hitSpinPillar(track, car, previousX, previousZ, road);
  const moved = Math.hypot(car.x - previousX, car.z - previousZ);
  const wall = !pillar && !bullet && moved > wallDistance && hitWall(track, car, previousX, previousZ);
  const previousTrick = car.trickCount;
  advanceGlider(track, car, previousX, dt, !bullet && inputAvailable ? phone.pitch ?? 0 : 0, trickTap);
  if (car.trickCount !== previousTrick) car.trickFlashAt = raceTime;
  car.wallContact = wall;
  updateWrongWay(car, road, dt);
  const stage = drifting && turboStage(car);
  car.spinTime = Math.max(0, car.spinTime - dt);
  car.hoverSpin = Math.max(0, car.hoverSpin - dt);
  car.surface = bullet ? 'BULLET BILL' : star ? 'RAINBOW STAR' :
    pillar || (boosting && car.boostColor === pillarBoostColor) ? 'SPIN BOOST' :
    car.flight ? (car.flight.trickAt !== undefined && car.flight.time - car.flight.trickAt < trickSpinSeconds
      ? 'TRICK!' : car.flight.time > 0.26 ? 'GLIDING' : 'AIRBORNE') : spinning ? car.spinLabel : wall ? 'WALL' :
    boosting ? (mushroom ? (car.boostColor === goldenMushroomColor ? 'GOLDEN BOOST' : 'MUSHROOM BOOST') :
      trickBoost ? 'TRICK BOOST' : car.boostColor === hoverBoostColor ? 'HOVER BOOST' :
        turboStages.find(tier => tier.color === car.boostColor)?.label ?? 'TURBO') :
    stage ? stage.label + ' READY' :
    drifting ? 'DRIFTING' : car.speed < -0.2 ? 'REVERSING' : hover >= 0.5 ? 'HOVER MODE' : onRoad ? 'ON TRACK' : 'OFF ROAD';
  car.surfaceColor = bullet || star ? itemInfo[car.power].color : pillar ? pillarBoostColor :
    spinning ? car.spinColor : wall ? '#ffc29f' : boosting ? car.boostColor : stage ? stage.color : '';
}

let view;
let halfWidth, halfHeight, frustumSide, frustumNormal;
const near = 0.3;
const projected = [];
const projectionPool = [];
const flatFace = [];
let depthLayer;
let depthInitialized = false;

function cameraSpace([x, y, z], output = [0, 0, 0]) {
  const dx = x - view.x;
  const dz = z - view.z;
  const dy = y - view.y;
  output[0] = dx * view.rx + dy * view.ry + dz * view.rz;
  output[1] = dx * view.ux + dy * view.uy + dz * view.uz;
  output[2] = dx * view.fx + dy * view.fy + dz * view.fz;
  return output;
}

function surfaceOffset(x, surface, right, up, ahead) {
  if (surface.point) {
    return surface.point.map((value, i) =>
      value + right * surface.right[i] + up * surface.up[i] + ahead * surface.forward[i]);
  }
  return [x + right, surface.y + up * surface.cos + ahead * surface.sin,
    surface.z - up * surface.sin + ahead * surface.cos];
}

function orientCamera(x, y, z, yaw, pitch, surfaceSin = 0, surfaceCos = 1) {
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  const sp = Math.sin(pitch), cp = Math.cos(pitch);
  const fy = cos * surfaceSin;
  const fz = cos * surfaceCos;
  return {
    x, y, z,
    rx: cos, ry: -sin * surfaceSin, rz: -sin * surfaceCos,
    ux: sin * sp, uy: fy * sp + surfaceCos * cp, uz: fz * sp - surfaceSin * cp,
    fx: sin * cp, fy: fy * cp - surfaceCos * sp, fz: fz * cp + surfaceSin * sp,
  };
}

function orientOnSurface(position, yaw, pitch, surface) {
  const local = orientCamera(...position, yaw, pitch);
  const worldAxis = (x, y, z) => surface.right.map((axis, i) =>
    axis * x + surface.up[i] * y + surface.forward[i] * z);
  const [rx, ry, rz] = worldAxis(local.rx, local.ry, local.rz);
  const [ux, uy, uz] = worldAxis(local.ux, local.uy, local.uz);
  const [fx, fy, fz] = worldAxis(local.fx, local.fy, local.fz);
  return { x: position[0], y: position[1], z: position[2], rx, ry, rz, ux, uy, uz, fx, fy, fz };
}

function chaseDistance(camera) {
  return chase.distance + camera.speed * chase.speedPullback + camera.finishZoom * 1.1;
}

function chasePitch(distance) {
  return Math.atan2(chase.height - chase.targetHeight, distance + chase.lookAhead);
}

function elevatedView(track, car, distance, pitch) {
  const { camera } = car;
  const { yaw } = camera;
  const surface = track.profile(car.z, car.x, car.roadRoute);
  const behindX = camera.x - Math.sin(yaw) * distance;
  const behindZ = camera.z - Math.cos(yaw) * distance;
  if (surface.point) {
    const origin = surfaceOffset(car.x, surface, behindX - car.x,
      chase.height + 0.56 + car.jumpHeight * 0.26, behindZ - car.z);
    return orientOnSurface(origin, yaw, pitch * 0.86, surface);
  }
  if (camera.flightHeight !== null || car.flight) {
    const air = track.profile(camera.z, camera.x);
    air.y = camera.flightHeight ?? car.flight.y;
    const [x, y, z] = surfaceOffset(camera.x, air, behindX - camera.x, chase.height, behindZ - camera.z);
    return orientCamera(x, y, z, yaw, pitch, air.sin, air.cos);
  }
  const [x, y, z] = track.surfacePoint(behindX, behindZ, chase.height);
  const [aimX, aimY, aimZ] = surfaceOffset(car.x, surface,
    Math.sin(yaw) * chase.lookAhead, chase.targetHeight, Math.cos(yaw) * chase.lookAhead);
  const dx = aimX - x, dy = aimY - y, dz = aimZ - z;
  const forward = dy * surface.sin + dz * surface.cos;
  const normal = dy * surface.cos - dz * surface.sin;
  return orientCamera(x, y, z, Math.atan2(dx, forward),
    Math.atan2(-normal, Math.hypot(dx, forward)), surface.sin, surface.cos);
}

function smoothCameraView(current, target, positionBlend, angleBlend) {
  if (!current) return target;
  const mix = (key, blend) => current[key] + (target[key] - current[key]) * blend;
  const unit = (x, y, z) => {
    const length = Math.hypot(x, y, z);
    return [x / length, y / length, z / length];
  };
  const [fx, fy, fz] = unit(mix('fx', angleBlend), mix('fy', angleBlend), mix('fz', angleBlend));
  const x = mix('rx', angleBlend), y = mix('ry', angleBlend), z = mix('rz', angleBlend);
  const [ux, uy, uz] = unit(fy * z - fz * y, fz * x - fx * z, fx * y - fy * x);
  return { x: mix('x', positionBlend), y: mix('y', positionBlend), z: mix('z', positionBlend),
    fx, fy, fz, ux, uy, uz, rx: uy * fz - uz * fy, ry: uz * fx - ux * fz, rz: ux * fy - uy * fx };
}

function followCamera(track, car, dt) {
  const { camera } = car;
  const following = 1 - Math.exp(-8 * dt);
  camera.x += (car.x - camera.x) * following;
  camera.z += (car.z - camera.z) * following;
  if (car.flight || camera.flightHeight !== null) {
    const target = car.flight?.y ?? track.profile(car.z, car.x, car.roadRoute).y;
    camera.flightHeight ??= target;
    camera.flightHeight += (target - camera.flightHeight) * (1 - Math.exp(-14 * dt));
    if (!car.flight && Math.abs(target - camera.flightHeight) < 0.15) camera.flightHeight = null;
  }
  const turn = car.yaw - camera.yaw;
  camera.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-5 * dt));
  camera.speed += (Math.min(1.25, Math.max(0, car.speed / roadTopSpeed)) - camera.speed) * following;
  camera.finishZoom += ((car.finishedAt === null ? 0 : 1) - camera.finishZoom) * (1 - Math.exp(-2.6 * dt));
  if (track.elevated) {
    const distance = chaseDistance(camera);
    const target = elevatedView(track, car, distance, chasePitch(distance));
    // Horizontal chase already follows camera.x/z. Smooth the last bit of
    // world-space motion and the bank separately so the camera can follow a roll.
    camera.view = smoothCameraView(camera.view, target, 1 - Math.exp(-16 * dt), following);
  }
}

function projectFace(points, output) {
  output.length = points.length;
  for (let i = 0; i < points.length; i++) cameraSpace(points[i], output[i] ??= [0, 0, 0]);
}

function visibleFace(points) {
  let inFront = false;
  let insideLeft = false;
  let insideRight = false;
  for (const [x, , z] of points) {
    const edge = z * frustumSide + 0.1;
    inFront ||= z >= near;
    insideLeft ||= x >= -edge;
    insideRight ||= x <= edge;
    if (inFront && insideLeft && insideRight) return true;
  }
  return false;
}

function polygon(points, color, seam = false) {
  if (visibleFace(points)) paintPolygon(points, color, seam);
}

function paintPolygon(points, color, seam = false) {
  ctx.beginPath();
  let previous = points.at(-1);
  for (const current of points) {
    const [x, y, z] = current;
    const [px, py, pz] = previous;
    if ((z >= near) !== (pz >= near)) {
      const t = (near - pz) / (z - pz);
      const scale = focal / near;
      ctx.lineTo(halfWidth + (px + (x - px) * t) * scale, halfHeight - (py + (y - py) * t) * scale);
    }
    if (z >= near) {
      const scale = focal / z;
      ctx.lineTo(halfWidth + x * scale, halfHeight - y * scale);
    }
    previous = current;
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  // Road strips are adjacent and can show subpixel gaps after projection.
  // Most other faces do not need an outline, so avoid a second draw operation.
  if (seam) {
    ctx.lineWidth = 0.55;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
}

function visitVisibleFaces(mesh, visit) {
  const location = [0, 0, 0];
  const inView = (center, radius) => {
    const [x, , z] = cameraSpace(center, location);
    return z + radius >= near && Math.abs(x) <= z * frustumSide + radius * frustumNormal + 0.1;
  };
  for (const group of mesh) {
    if (!inView(group.center, group.radius)) continue;
    for (const face of group.faces) {
      const { center, radius } = face;
      if (!inView(center, radius)) continue;
      visit(face);
    }
  }
}

function paint(mesh, seam = false) {
  visitVisibleFaces(mesh, ({ points, color }) => {
    projectFace(points, flatFace);
    polygon(flatFace, color, seam);
  });
}

function queueFace({ points, color, cull, opacity = 1 }) {
  const entry = projectionPool[projected.length] ??= { points: [] };
  const transformed = entry.points;
  projectFace(points, transformed);
  if (!visibleFace(transformed)) return;
  if (cull) {
    const [a, b, c] = transformed;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    if ((uy * vz - uz * vy) * a[0] + (uz * vx - ux * vz) * a[1] + (ux * vy - uy * vx) * a[2] >= 0) return;
  }
  entry.color = color;
  entry.opacity = opacity;
  projected.push(entry);
}

const kartMaterials = roster.map(driver => Object.fromEntries(Object.entries({
  body: driver.kart, accent: driver.accent, light: '#acfff9', trim: driver.ink,
  rubber: '#24303c', tread: '#131c27', metal: '#a1b8c8', dark: '#28323f',
  seat: '#40516a', tail: '#ff543e', ceramic: '#fff0d8', silver: '#c9d9eb',
}).map(([key, color]) => [key, Array.from({ length: 4 }, (_, shade) =>
  mix(color, '#102032', (3 - shade) * 0.11))])));
const wheelMaterials = Object.fromEntries(kartParts.wheels.map(wheels => [wheels.id, kartMaterials.map(materials => {
  if (!wheels.rim) return materials;
  const accent = materials.accent.map((_, shade) => mix(wheels.rim, '#102032', (3 - shade) * 0.11));
  return { ...materials, accent,
    ...(wheels.id === 'tread' ? { tread: ['#233951', '#34495e', '#3a5267', '#485e70'] } : {}) };
})]));

function appendKartPart(mesh, model, transform, materials, hubGlow = false) {
  const points = model.vertices.map(transform);
  for (const [face, material, shade] of model.faces) {
    mesh.push({
      points: face.map(index => points[index]),
      color: hubGlow && material === 'accent' ? '#7af6f2' : materials[material][shade],
    });
  }
}

function carMesh(car, preview = false) {
  const spin = car.spinTime > 0 ? tau * (1 - car.spinTime / bananaSpinTime) :
    car.hoverSpin > 0 ? car.hoverSpinDirection * tau * (1 - car.hoverSpin / hoverSpinSeconds) : 0;
  const jumpTrick = car.jumpTime > 0 && elapsed - raceStart - car.trickFlashAt < trickSpinSeconds;
  const trickPhase = jumpTrick ? (elapsed - raceStart - car.trickFlashAt) / trickSpinSeconds :
    car.flight?.trickAt === undefined ? 0 : Math.min(1, (car.flight.time - car.flight.trickAt) / trickSpinSeconds);
  const trickSpin = (jumpTrick ? 1 : car.flight?.trickDirection ?? 0) * tau * trickPhase ** 2 * (3 - 2 * trickPhase);
  const sin = Math.sin(car.yaw + car.slip + spin + trickSpin);
  const cos = Math.cos(car.yaw + car.slip + spin + trickSpin);
  const driver = roster[car.character];
  const materials = kartMaterials[car.character];
  const mesh = [];
  const surface = preview ? { y: 0, z: 0, sin: 0, cos: 1 } : track.profile(car.z, car.x, car.roadRoute);
  if (car.flight) surface.y = car.flight.y;
  const hover = car.wheelFold;
  const hopPhase = 1 - car.hoverHop / hoverHopSeconds;
  const hopLift = car.hoverHop > 0 ? Math.sin(Math.PI * hopPhase) * 0.56 : 0;
  const hoverLift = hover * (0.19 + 0.035 * Math.sin(car.effectTime * 7)) + hopLift + (car.jumpHeight ?? 0);
  const pitch = car.flight ? Math.atan2(car.flight.rise, Math.max(1, car.speed)) * 0.46 + car.flight.pitch * 0.48 :
    Math.atan((surface.slopeX ?? 0) * sin);
  const pitchSin = Math.sin(pitch), pitchCos = Math.cos(pitch);
  const roll = car.flight ? 0 : -car.steering * hover * Math.min(1, Math.abs(car.speed) / 8) * 0.16;
  const rollSin = Math.sin(roll), rollCos = Math.cos(roll);
  const place = ([x, y, z]) => {
    const across = x * rollCos - y * rollSin;
    const bankedUp = x * rollSin + y * rollCos;
    const ahead = z * pitchCos - bankedUp * pitchSin;
    const up = bankedUp * pitchCos + z * pitchSin;
    const size = kartScale * (car.shockUntil > elapsed - raceStart ? 0.66 : 1);
    return surfaceOffset(car.x, surface, size * (across * cos + ahead * sin),
      (up * (1 - 0.14 * car.landingSquash) + hoverLift) * size, size * (ahead * cos - across * sin));
  };
  if (car.powerTime > 0 && car.power === 'bullet') {
    const placeBullet = point => place(point.map(value => value * bulletScale));
    ellipsoid(mesh, placeBullet, [0, 1.35, 0.2], [1.22, 1.14, 2.55], ['#1a2437', '#313d59', '#546384']);
    ellipsoid(mesh, placeBullet, [0, 1.35, -1.85], [1.06, 0.96, 0.55], ['#663f3d', '#d08a52', '#f8b06d']);
    for (const side of [-1, 1]) {
      ellipsoid(mesh, placeBullet, [1.02 * side, 1.47, 0.62], [0.19, 0.31, 0.88],
        ['#3ba6d9', '#7ae8ff', '#dafaff']);
    }
    return mesh;
  }
  if (car.plantUntil > 0 && car.plantUntil > elapsed - raceStart && car.finishedAt === null) {
    const biteAge = elapsed - raceStart - car.chompAt;
    const jaw = 0.08 + 0.26 * Math.max(0, 1 - biteAge / 0.24);
    ellipsoid(mesh, place, [0, 0.8, 1.48], [0.19, 0.65, 0.19], ['#257c4b', '#49ae54']);
    ellipsoid(mesh, place, [0, 1.33 + jaw, 1.52], [0.50, 0.21, 0.47], ['#663958', '#b45880', '#e587a2']);
    ellipsoid(mesh, place, [0, 1.31 - jaw, 1.60], [0.48, 0.18, 0.42], ['#6e3b5e', '#e595b2']);
    for (const side of [-1, 1]) {
      box(mesh, place, side * 0.19 - 0.05, 1.29 + jaw, 1.83, 0.1, 0.12, 0.10, ['#fff0d1']);
    }
  }
  const wheelTilt = hover * Math.PI / 2;
  const tiltSin = Math.sin(wheelTilt);
  const tiltCos = Math.cos(wheelTilt);
  const { body, wheels, glider } = car.parts;
  const [bodyWidth, bodyHeight, bodyLength] = body.scale;
  const rideHeight = 0.35 * (wheels.radius - 1);
  const bodyPlace = ([x, y, z]) => place([x * bodyWidth, y * bodyHeight + rideHeight, z * bodyLength]);
  if (car.glider > 0.015) {
    const deployment = car.glider;
    const mast = 1.85 + 1.4 * deployment + rideHeight;
    box(mesh, place, -0.065, 1.15 + rideHeight, -0.5, 0.13, mast - 1.15 - rideHeight, 0.13, ['#b9d2dc']);
    const wingPlace = ([x, y, z]) => {
      const flutter = (Math.sin(elapsed * 12 + Math.sign(x) * 1.15) * 0.105 +
        Math.sin(elapsed * 6) * 0.14) * deployment * Math.abs(x) / 4.08;
      return place([x * deployment, mast + y * deployment + flutter,
        z * (0.42 + 0.58 * deployment) - 0.28 + flutter * 0.5]);
    };
    if (glider.id === 'sail') {
      for (const side of [-1, 1]) {
        const panels = [
          [[0, 0.34, 1.13], [2.1, 0.33, 0.96], [2.3, 0.27, -1.26], [0, 0.13, -1.45]],
          [[2.1, 0.33, 0.96], [3.85, 0.1, 0.63], [4.35, -0.08, -0.9], [2.3, 0.27, -1.26]],
        ];
        for (const [i, panel] of panels.entries()) {
          mesh.push({ points: panel.map(([x, y, z]) => wingPlace([x * side, y, z])),
            color: i === 0 ? materials.ceramic[3] : materials.accent[2] });
        }
      }
    } else if (glider.id === 'dart') {
      appendKartPart(mesh, gliderModel, ([x, y, z]) =>
        wingPlace([x * 0.73, y * 0.48 - Math.abs(x) * 0.06, z * 0.92 - Math.abs(x) * 0.35]), materials);
    } else {
      appendKartPart(mesh, gliderModel, wingPlace, materials);
    }
  }
  for (const side of [-1, 1]) {
    for (const axle of [-1, 1]) {
      const rear = axle === -1;
      const wheelYaw = rear ? 0 : car.steering * 0.32 * (1 - hover);
      const wheelCos = Math.cos(wheelYaw);
      const wheelSin = Math.sin(wheelYaw);
      const radius = (rear ? 0.54 : 0.42) * wheels.radius;
      const tireWidth = (rear ? 0.52 : 0.40) * wheels.width;
      const wheelSpin = car.wheelTravel / radius;
      const spinSin = Math.sin(wheelSpin), spinCos = Math.cos(wheelSpin);
      const wheelPlace = ([x, y, z]) => {
        const axlePoint = x * tireWidth * side;
        const spunY = (y * spinCos - z * spinSin) * radius;
        const spunZ = (y * spinSin + z * spinCos) * radius;
        const across = axlePoint * tiltCos - spunY * tiltSin * side;
        const up = axlePoint * tiltSin * side + spunY * tiltCos;
        return place([side * (1.08 * body.stance + 0.22 * hover) + across * wheelCos + spunZ * wheelSin,
          up + radius, axle * 0.98 * body.wheelbase - across * wheelSin + spunZ * wheelCos]);
      };
      appendKartPart(mesh, tire, wheelPlace, wheelMaterials[wheels.id][car.character], hover > 0.55);
    }
  }
  appendKartPart(mesh, chassis, bodyPlace, materials);
  bodyTrim(mesh, bodyPlace, body.id, driver);
  driverMesh(mesh, ([x, y, z]) => place([x, y + rideHeight + 0.58 * (bodyHeight - 1), z]), car, driver);
  if (preview) return mesh;
  const held = car.inventoryItems[0];
  if (held && !held.roulette && car.finishedAt === null) {
    const hover = 0.34 + 0.12 * Math.sin(car.effectTime * 5);
    const projectile = itemInfo[held.type].projectile;
    if (held.type === 'eight') {
      for (const [i, type] of held.remaining.entries()) {
        if (!type) continue;
        const [offX, offZ] = orbitOffset(car, i, eightItems.length);
        for (const face of type === 'coin' ? coinMesh : itemMeshes[type]) {
          mesh.push({ ...face, points: face.points.map(([x, y, z]) =>
            place([x * 0.58 + offX, y * 0.58 + hover, z * 0.58 + offZ])) });
        }
      }
    } else if (projectile || held.type === 'green') {
      for (let i = 0; i < held.uses; i++) {
        const [offX, offZ] = projectile ? orbitOffset(car, i, held.uses) : [0, -2.65];
        for (const face of itemMeshes[projectile ?? 'green']) {
          mesh.push({ ...face, points: face.points.map(([x, y, z]) => place([
            x * 0.8 + offX, y * 0.8 + hover, z * 0.8 + offZ,
          ])) });
        }
      }
    }
  }
  const toss = (elapsed - raceStart - car.coinTossAt) / coinTossSeconds;
  if (toss >= 0 && toss < 1) {
    const angle = toss * tau * 3.4;
    const lift = 1.45 + Math.sin(Math.PI * toss) * 2.6;
    for (const face of coinMesh) mesh.push({ ...face, opacity: Math.min(1, (1 - toss) * 7),
      points: face.points.map(([x, y, z]) => place([x * Math.cos(angle) + z * Math.sin(angle),
        y + lift, z * Math.cos(angle) - x * Math.sin(angle) + 0.25])) });
  }
  if (car.powerTime > 0 && car.power === 'star') {
    const phase = elapsed * 5.5;
    for (const [index, face] of mesh.entries()) {
      const hue = (phase * 60 + face.points[0][0] * 72 + face.points[0][1] * 47 + index * 0.71) % 360;
      face.color = rainbowPaint[Math.floor((hue + 360) % 360 / 15)];
    }
  }
  return mesh;
}

function bodyTrim(mesh, place, model, driver) {
  const paint = mix(driver.kart, '#000000', 0.28);
  const colors = [paint, driver.accent, paint, driver.accent, driver.accent];
  if (model === 'trail') {
    const cage = ['#405f76', '#a2c1d5', '#769aaf'];
    for (const x of [-0.66, 0.52]) {
      box(mesh, place, x, 0.52, -0.93, 0.14, 1.42, 0.15, cage);
      box(mesh, place, x, 1.79, -0.93, 0.14, 0.14, 1.34, cage);
      box(mesh, ([px, y, z]) => place([px, y, z - (y - 0.56) * 0.48]),
        x, 0.56, 0.92, 0.14, 1.36, 0.15, cage);
    }
    box(mesh, place, -0.66, 1.79, -0.93, 1.32, 0.14, 0.16, cage);
    box(mesh, place, -0.95, 0.29, 1.48, 1.90, 0.24, 0.22, cage);
  } else if (model === 'arrow') {
    box(mesh, place, -0.94, 0.31, 1.19, 1.88, 0.12, 0.52, colors);
    box(mesh, place, -0.96, 1.09, -1.68, 1.92, 0.13, 0.47, colors);
    for (const x of [-0.66, 0.53]) box(mesh, place, x, 0.55, -1.55, 0.13, 0.54, 0.21, ['#536e70']);
  } else if (model === 'zip') {
    ellipsoid(mesh, place, [0, 0.44, 1.40], [0.79, 0.28, 0.50], colors, 4, 8);
    for (const x of [-0.68, 0.68]) {
      ellipsoid(mesh, place, [x, 0.46, -1.55], [0.20, 0.21, 0.24], ['#5e708a', '#add5e2'], 3, 8);
    }
  } else {
    standardSpoiler(mesh, place, driver, colors);
  }
}

function standardSpoiler(mesh, place, driver, colors) {
  const planes = {
    slim: [[1.5, 0.95, 0.30]], wide: [[1.9, 0.93, 0.42]], tall: [[1.55, 1.15, 0.36]],
    twin: [[1.6, 0.88, 0.28], [1.6, 1.10, 0.28]], none: [],
  }[driver.wing];
  const top = Math.max(0, ...planes.map(([, y]) => y));
  if (top) for (const x of [-0.51, 0.38]) box(mesh, place, x, 0.61, -1.35, 0.13, top - 0.58, 0.19, ['#536e70']);
  for (const [width, y, depth] of planes) box(mesh, place, -width / 2, y, -1.44 - (depth - 0.42) / 2, width, 0.09, depth, colors);
  if (driver.wing === 'tall') for (const side of [-1, 1]) box(mesh, place, side * 0.82 - 0.04, 0.95, -1.45, 0.08, 0.42, 0.4, [driver.accent]);
  if (driver.wing === 'none') box(mesh, place, -0.82, 0.34, -1.64, 1.64, 0.16, 0.26, [driver.accent]);
}

function previewKart(canvas, character, parts) {
  const context = canvas.getContext('2d');
  const { width, height } = canvas;
  context.clearRect(0, 0, width, height);
  const scale = Math.min(width / 5.8, height / 3.1);
  const faces = carMesh({ character, parts, x: 0, z: 0, yaw: 0, speed: 0, slip: 0, steering: 0,
    wheelFold: 0, wheelTravel: 0, hoverHop: 0, effectTime: 0, landingSquash: 0, glider: 1 }, true);
  const yaw = 0.67, pitch = 0.24;
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  const vertical = Math.cos(pitch), tilt = Math.sin(pitch);
  const projected = faces.map(face => {
    let depth = 0;
    const points = face.points.map(([x, y, z]) => {
      const toward = x * sin + z * cos;
      depth += toward * vertical + y * tilt;
      return [width / 2 + (x * cos - z * sin) * scale, height * 0.84 + (toward * tilt - y * vertical) * scale];
    });
    return { points, depth: depth / points.length, color: face.color };
  });
  projected.sort((a, b) => a.depth - b.depth);
  for (const { points, color } of projected) {
    context.beginPath();
    context.moveTo(...points[0]);
    for (const point of points.slice(1)) context.lineTo(...point);
    context.closePath();
    context.fillStyle = context.strokeStyle = color;
    context.lineWidth = 0.65;
    context.fill();
    context.stroke();
  }
}

function ellipsoid(mesh, place, center, radii, shades, bands = 5, slices = 10) {
  const rows = Array.from({ length: bands + 1 }, (_, row) => {
    const latitude = Math.PI * (row / bands - 0.5);
    return Array.from({ length: slices }, (_, i) => {
      const longitude = i * tau / slices;
      return place([
        center[0] + radii[0] * Math.cos(latitude) * Math.cos(longitude),
        center[1] + radii[1] * Math.sin(latitude),
        center[2] + radii[2] * Math.cos(latitude) * Math.sin(longitude),
      ]);
    });
  });
  for (let row = 0; row < bands; row++) {
    for (let i = 0; i < slices; i++) {
      const next = (i + 1) % slices;
      const shade = Math.min(shades.length - 1, Math.floor((row + Number(i < slices / 2)) * shades.length / (bands + 1)));
      const points = [rows[row][i], rows[row + 1][i], rows[row + 1][next], rows[row][next]];
      if (row === 0) points.pop();
      else if (row === bands - 1) points.splice(2, 1);
      mesh.push({ points, color: shades[shade], cull: true });
    }
  }
}

function driverMesh(mesh, kartPlace, car, driver) {
  const lean = car.steering * 0.16;
  const place = ([x, y, z]) => kartPlace([x + (y - 0.72) * lean, y, z]);
  ellipsoid(mesh, place, [0, 1.10, -0.20], [0.31, 0.39, 0.24], [driver.ink, driver.suit, driver.suit]);
  ellipsoid(mesh, place, [0, 1.36, -0.20], [0.33, 0.10, 0.27], [mix(driver.accent, driver.ink, 0.45), driver.accent]);
  driverHead(mesh, place, driver);
  for (const x of [-0.355, 0.355]) {
    ellipsoid(mesh, place, [x * 0.84, 1.06, 0.13], [0.11, 0.12, 0.25], [driver.ink, mix(driver.suit, '#ffffff', 0.14)]);
    ellipsoid(mesh, place, [x * 0.92, 0.99, 0.35], [0.095, 0.09, 0.095], [mix(driver.accent, driver.ink, 0.3), driver.accent]);
  }
}

function driverHead(mesh, place, driver) {
  ellipsoid(mesh, place, [0, 1.72, -0.17], [0.41, 0.37, 0.39], [driver.ink, driver.helmet, driver.helmet]);
  for (const [x, y, radius, height] of headDetails(driver.shape)) {
    ellipsoid(mesh, place, [x, 1.72 + y, -0.18], [radius, height, radius],
      [driver.ink, driver.suit, driver.helmet]);
  }
  ellipsoid(mesh, place, [0, 1.73, 0.085], [0.35, 0.168, 0.157], [driver.visor, mix(driver.visor, '#ffffff', 0.18), mix(driver.visor, '#ffffff', 0.55)]);
  for (const x of [-0.355, 0.355]) {
    ellipsoid(mesh, place, [x, 1.72, -0.20], [0.083, 0.14, 0.12], [driver.ink, driver.suit]);
    ellipsoid(mesh, place, [x * 0.39, 1.745, 0.233], [0.052, 0.038, 0.018], ['#c0d9dc', '#f2f7e6']);
  }
  box(mesh, place, -0.075, 1.60, -0.564, 0.15, 0.21, 0.04, [driver.suit]);
}

function avatar(driver) {
  const mesh = [];
  driverHead(mesh, point => point, driver);
  const faces = mesh.map(({ points, color }) => {
    const depth = points.reduce((sum, [x, , z]) => sum + z * 0.94 + x * 0.34, 0) / points.length;
    const projected = points.map(([x, y, z]) => {
      const horizontal = -x * 0.94 + z * 0.34;
      const vertical = (y - 1.78) * 0.98 - (z * 0.94 + x * 0.34) * 0.19;
      return `${(40 + horizontal * 61).toFixed(1)},${(43 - vertical * 61).toFixed(1)}`;
    }).join(' ');
    return { depth, polygon: `<polygon points="${projected}" fill="${color}" stroke="${color}" stroke-width=".3"/>` };
  });
  faces.sort((a, b) => a.depth - b.depth);
  return `<svg viewBox="0 0 80 78" aria-hidden="true">${faces.map(face => face.polygon).join('')}</svg>`;
}

const sparkShapes = [
  { vertices: [[0, 1, 0], [0, -1, 0], [-1, 0, 0], [1, 0, 0], [0, 0, -1.4], [0, 0, 1.4]],
    faces: [[0, 2, 4], [0, 4, 3], [0, 3, 5], [0, 5, 2], [1, 4, 2], [1, 3, 4], [1, 5, 3], [1, 2, 5]] },
  { vertices: [[-1, -0.35, 0.6], [0.65, -0.45, 0.6], [-0.15, 0.65, 0.6], [0.7, 0.35, -4]],
    faces: [[0, 2, 1], [0, 1, 3], [1, 2, 3], [2, 0, 3]] },
  { vertices: [[0, 0.6, 1.4], [-0.6, -0.4, 0.9], [0.7, -0.4, 0.9],
      [0, 0.3, -1.8], [-0.4, -0.3, -2], [0.45, -0.3, -2]],
    faces: [[0, 1, 2], [3, 5, 4], [0, 3, 4, 1], [1, 4, 5, 2], [2, 5, 3, 0]] },
];

function drawTurbo(car) {
  const stage = turboStage(car);
  const rainbow = car.powerTime > 0 && car.power === 'star';
  const boosting = car.boostTime > 0 || car.powerTime > 0;
  const drifting = Boolean(car.driftDirection) && !car.flight && !car.jumpTime;
  const trickAge = elapsed - raceStart - car.trickFlashAt;
  if (!drifting && !boosting && trickAge >= 0.52) return;
  const color = car.powerTime > 0 ? itemInfo[car.power].color : boosting ? car.boostColor : stage?.spark ?? '#ffd22b';
  const sin = Math.sin(car.yaw + car.slip);
  const cos = Math.cos(car.yaw + car.slip);
  const surface = track.profile(car.z, car.x, car.roadRoute);
  if (car.flight) surface.y = car.flight.y;
  if (trickAge < 0.52) {
    const t = trickAge / 0.52;
    const radius = 0.85 + t * 2.45;
    const point = (i, r) => surfaceOffset(car.x, surface, r * Math.sin(i * tau / 18),
      0.45 + (car.jumpHeight ?? 0) * kartScale + t * 0.9, r * Math.cos(i * tau / 18));
    for (let i = 0; i < 18; i++) queueFace({ color: rainbowColors[i % 6], opacity: 0.92 * (1 - t),
      points: [point(i, radius), point(i + 1, radius), point(i + 1, radius - 0.13), point(i, radius - 0.13)] });
  }
  if (!drifting && !boosting) return;
  const atTire = (x, y, z) => surfaceOffset(car.x, surface, kartScale * (x * cos + z * sin),
    y * kartScale, kartScale * (z * cos - x * sin));
  const particle = (ring, low, high, tint, shade, opacity) => {
    for (let j = 0; j < ring.length; j++) {
      const next = ring[(j + 1) % ring.length];
      queueFace({ color: tint, opacity, points: [ring[j], next, high] });
      queueFace({ color: shade, opacity, points: [next, ring[j], low] });
    }
  };
  for (const side of [-1, 1]) {
    if (drifting) {
      for (let i = 0; i < 4; i++) {
        const t = (car.effectTime * 3.1 + i * 0.25) % 1;
        const x = side * (1.3 + t * 1.65), y = 0.12 + t * 0.24, z = -1.18 - t * 2.8;
        const puff = 0.17 + t * 0.74;
        particle([atTire(x - puff, y, z), atTire(x, y, z - puff), atTire(x + puff, y, z),
          atTire(x, y, z + puff)], atTire(x, Math.max(0.04, y - puff * 0.16), z),
        atTire(x, y + puff * 0.34, z), '#b5b6c4', '#797d8d', (1 - t) * 0.29);
      }
    }
    for (let i = 0; i < (boosting ? 15 : 9); i++) {
      const life = car.effectTime * (boosting ? 5.8 : 3.8) + i * 0.618 + side * 0.13 + 1;
      const t = life % 1;
      const seed = Math.floor(life) * 151 + i * 53 + car.number * 23 + side * 997;
      const sample = salt => {
        const value = Math.sin(seed + salt) * 43758.5453;
        return value - Math.floor(value);
      };
      const x = side * (1.02 + t * (boosting ? 0.75 : sample(1) * 2.45)) + (sample(2) - 0.5) * t * 0.52;
      const z = -1.04 - t * (boosting ? 6.5 : 0.9 + sample(3) * 3.7);
      const y = 0.15 + Math.sin(t * Math.PI) * (boosting ? 0.85 : 0.32 + sample(4) * 1.65);
      const size = 0.03 + (1 - t) * (boosting ? 0.22 : 0.12 + sample(5) * 0.22);
      const tint = rainbow ? rainbowColors[(i + Math.floor(car.effectTime * 15)) % rainbowColors.length] : color;
      if (!boosting) {
        const shape = sparkShapes[Math.floor(sample(6) * sparkShapes.length)];
        const spin = sample(7) * tau + t * 2;
        const c = Math.cos(spin), s = Math.sin(spin);
        const vertices = shape.vertices.map(([a, b, d]) => atTire(x + size * (a * c + d * s),
          Math.max(0.035, y + size * b), z + size * (d * c - a * s)));
        const opacity = Math.min(1, (1 - t) * 2.6);
        for (const [face, corners] of shape.faces.entries()) {
          queueFace({ points: corners.map(index => vertices[index]), opacity,
            color: face % 3 ? tint : stage?.shade ?? '#ed8820' });
        }
        continue;
      }
      const [px, py, pz] = cameraSpace(atTire(x, y, z));
      const spread = boosting ? size * 1.55 : size;
      const points = [[px - spread, py, pz], [px, py + size, pz], [px + spread, py, pz], [px, py - size, pz]];
      if (track.elevated) {
        if (!visibleFace(points)) continue;
        const entry = projectionPool[projected.length] ??= { points: [] };
        entry.points.length = points.length;
        for (let j = 0; j < points.length; j++) {
          const point = entry.points[j] ??= [0, 0, 0];
          [point[0], point[1], point[2]] = points[j];
        }
        entry.color = tint;
        entry.opacity = 1;
        projected.push(entry);
      } else polygon(points, tint);
    }
  }
}

function lightningMesh(surface, origin, age) {
  const mesh = [];
  const up = surface.up ?? [0, surface.cos, -surface.sin];
  const right = [view.rx, view.ry, view.rz];
  const depth = [view.fx, view.fy, view.fz];
  const visible = Math.max(0, 1 - age / 0.42);
  const point = (level, x, z) => origin.map((value, i) => value + up[i] * level + right[i] * x + depth[i] * z);
  const bolt = [point(0.58, 0, 0), point(2.1, 0.27, 0.15), point(3.5, -0.46, 0.38),
    point(5.6, 0.54, -0.15), point(7.5, -0.43, 0.22), point(13, 0.35, 0.4)];
  const segment = (a, b, width, color, opacity) => {
    const edge = (p, sign) => p.map((value, i) => value + right[i] * width * sign);
    mesh.push({ points: [edge(a, -1), edge(a, 1), edge(b, 1), edge(b, -1)], color, opacity });
  };
  const reached = Math.max(1, Math.min(bolt.length - 1, Math.ceil(age * 62)));
  for (let i = bolt.length - reached; i < bolt.length; i++) {
    segment(bolt[i - 1], bolt[i], 0.22, '#9f81ff', visible * 0.60);
    segment(bolt[i - 1], bolt[i], 0.075, '#fffef3', visible);
  }
  if (reached >= 3) segment(bolt[3], point(4.7, 1.35, 0.1), 0.07, '#e4d7ff', visible * 0.8);
  if (reached >= 4) segment(bolt[2], point(2.9, -1.25, 0.3), 0.055, '#e4d7ff', visible * 0.8);
  return mesh;
}

const blueBlastMesh = [];
ellipsoid(blueBlastMesh, point => point, [0, 0, 0], [1, 1, 1],
  ['#3a7af5', '#5f9dff', '#7fd2ff', '#bcf4ff', '#679fff'], 12, 24);

const shellMesh = [];
ellipsoid(shellMesh, point => point, [0, 0.44, 0], [0.78, 0.19, 0.68],
  ['#42674b', '#e5edc7', '#fff1d6']);
ellipsoid(shellMesh, point => point, [0, 0.6, 0], [0.71, 0.48, 0.61],
  ['#226442', '#2ca849', '#77e45b', '#b6ff93']);
const itemMeshes = { green: shellMesh };
itemMeshes.ghost = [];
ellipsoid(itemMeshes.ghost, point => point, [0, 0.57, 0], [0.41, 0.64, 0.40], ['#b8bddc', '#eaf2ff'], 4, 7);
for (const x of [-0.14, 0.14]) {
  ellipsoid(itemMeshes.ghost, point => point, [x, 0.58, 0.36], [0.08, 0.13, 0.08], ['#34354e'], 3, 6);
}
const starOutline = Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 ? 0.32 : 0.72;
  return [r * Math.sin(i * tau / 10), 0.68 + r * Math.cos(i * tau / 10)];
});
itemMeshes.star = starOutline.flatMap(([x, y], i) => {
  const [nextX, nextY] = starOutline[(i + 1) % starOutline.length];
  return [-1, 1].map(side => ({ color: i % 2 ? '#ffac42' : '#fff080',
    points: [[0, 0.68, side * 0.19], [x, y, 0], [nextX, nextY, 0]] }));
});
itemMeshes.mushroom = [];
ellipsoid(itemMeshes.mushroom, point => point, [0, 0.33, 0], [0.29, 0.32, 0.29], ['#d9a975', '#fff0c7'], 3, 7);
ellipsoid(itemMeshes.mushroom, point => point, [0, 0.70, 0], [0.61, 0.37, 0.58], ['#a02f43', '#ed4f56', '#ff8481'], 3, 8);
for (const [type, shades] of [
  ['red', ['#6d1930', '#d62b46', '#ff6b72', '#ffb49f']],
  ['blue', ['#1b387a', '#325cd7', '#6e9cff', '#d4eeff']],
]) {
  itemMeshes[type] = shellMesh.slice(0, shellMesh.length / 2);
  ellipsoid(itemMeshes[type], point => point, [0, 0.6, 0], [0.71, 0.48, 0.61], shades);
}
itemMeshes.fire = [];
ellipsoid(itemMeshes.fire, point => point, [0, 0.68, 0], [0.48, 0.48, 0.48],
  ['#8d2428', '#dc4532', '#fa851d', '#ffdb52']);
itemMeshes.bomb = [];
ellipsoid(itemMeshes.bomb, point => point, [0, 0.78, 0], [0.62, 0.63, 0.62],
  ['#182036', '#28324e', '#465879']);
box(itemMeshes.bomb, point => point, -0.08, 1.32, -0.08, 0.16, 0.26, 0.16, ['#fbb351']);
for (const x of [-0.46, 0.16]) {
  box(itemMeshes.bomb, point => point, x, 0, -0.25, 0.3, 0.21, 0.5, ['#e2a44f']);
}
itemMeshes.boomerang = [
  { points: [[-0.83, 0.8, 0.53], [0, 0.8, -0.38], [0.83, 0.8, 0.53], [0, 0.8, 0.04]], color: '#ffbb71' },
  { points: [[-0.83, 0.62, 0.53], [0, 0.62, -0.38], [0.83, 0.62, 0.53], [0, 0.62, 0.04]], color: '#b76a4d' },
];
const itemBoxMesh = [];
box(itemBoxMesh, point => point, -0.86, -0.86, -0.86, 1.72, 1.72, 1.72,
  ['#4366c8', '#7d80ff', '#93e8ff', '#6489e5', '#bdf6ff']);
const boxGlyph = [[-0.29, 0.29, 0.58, 0.15], [0.14, 0.02, 0.15, 0.27],
  [-0.14, -0.12, 0.43, 0.14], [-0.14, -0.31, 0.15, 0.2], [-0.14, -0.55, 0.15, 0.14]];
for (let side = 0; side < 4; side++) {
  const angle = side * Math.PI / 2;
  const place = (x, y) => [x * Math.cos(angle) + 0.87 * Math.sin(angle), y,
    -x * Math.sin(angle) + 0.87 * Math.cos(angle)];
  for (const [x, y, w, h] of boxGlyph) {
    itemBoxMesh.push({ points: [place(x, y), place(x + w, y), place(x + w, y + h), place(x, y + h)],
      color: '#f3ffff' });
  }
}

const bananaMesh = [];
ellipsoid(bananaMesh, point => point, [0, 0.38, 0], [0.19, 0.38, 0.19],
  ['#bb8b26', '#ebc638', '#ffed73']);
for (let peel = 0; peel < 3; peel++) {
  const angle = 0.35 + peel * tau / 3;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const place = (width, y, out) => [sin * out + cos * width, y, cos * out - sin * width];
  const base = place(0, 0.69, 0.06);
  const left = place(-0.28, 0.19, 0.45);
  const right = place(0.28, 0.19, 0.45);
  const fold = place(0, 0.30, 0.58);
  const tip = place(0, 0.09, 1.04);
  bananaMesh.push(
    { points: [base, left, fold], color: '#ffe15b' },
    { points: [base, fold, right], color: '#b38922' },
    { points: [left, tip, fold], color: '#e7bf34' },
    { points: [right, fold, tip], color: '#fff08b' },
  );
}
const coinMesh = [];
ellipsoid(coinMesh, point => point, [0, 0.87, 0], [0.47, 0.47, 0.105], ['#bd6f16', '#ffb738', '#fff0a4'], 4, 10);
for (const side of [-1, 1]) {
  coinMesh.push({ color: '#fff3a9', points: [[-0.08, 0.62, 0.108 * side], [0.08, 0.62, 0.108 * side],
    [0.08, 1.12, 0.108 * side], [-0.08, 1.12, 0.108 * side]] });
}

itemMeshes.banana = bananaMesh;

const smooth = t => t * t * (3 - 2 * t);

function courseShot(shot, t, course = track) {
  const index = Math.round(shot.progress * course.centerline.length);
  const point = (i, offset) => {
    const [x, , z] = course.coursePoint(i, offset);
    return course.surfacePoint(x, z);
  };
  const [targetX, targetY, targetZ] = point(index + 7, 0);
  const [ax, ay, az] = point(index - 13, shot.side * 28);
  const [bx, by, bz] = point(index - 13 + shot.sweep, shot.side * 18);
  const x = ax + (bx - ax) * t;
  const z = az + (bz - az) * t;
  const height = Math.max(targetY * 0.65, ay + (by - ay) * t) + shot.height;
  const yaw = Math.atan2(targetX - x, targetZ - z);
  const pitch = Math.atan2(height - targetY - 0.5, Math.hypot(targetX - x, targetZ - z));
  return { x, z, yaw, pitch, height };
}

function panCourse(now) {
  const still = reduceMotion.matches;
  if (still && lastFilmDraw !== -Infinity &&
      filmSize === courseFilm.clientWidth + 'x' + courseFilm.clientHeight) return;
  if (now - lastFilmDraw < 34) return;
  lastFilmDraw = now;
  filmSize = courseFilm.clientWidth + 'x' + courseFilm.clientHeight;
  const beat = still ? 0.5 : now / 9400;
  const shotIndex = Math.floor(beat);
  const home = room.phase === 'menu';
  const course = home ? trackList[shotIndex % trackList.length] : track;
  const scenery = sceneFor(course);
  const shot = scenery.filmShots[Math.floor(shotIndex / (home ? trackList.length : 1)) % scenery.filmShots.length];
  const phase = beat % 1;
  courseFilm.style.opacity = still ? 1 : 0.42 + 0.58 * Math.min(1, phase * 14, (1 - phase) * 14);
  if (home) setText(trackLabel, course.name.toUpperCase());
  draw(null, courseShot(shot, smooth(phase), course), undefined, course, scenery);
}

function gridCamera(car) {
  const t = smooth(Math.min(1, (elapsed - flyoverSeconds) / gridSeconds));
  const bearing = car.yaw + (1 - t) * car.gridSide * 2.28;
  const distance = chase.distance + (1 - t) * 2.8 - Math.sin(t * Math.PI) * 2.2;
  const height = chase.height - (1 - t) * 1.5;
  const x = car.x - Math.sin(bearing) * distance;
  const z = car.z - Math.cos(bearing) * distance;
  const targetX = car.x + Math.sin(car.yaw) * chase.lookAhead * t ** 3;
  const targetZ = car.z + Math.cos(car.yaw) * chase.lookAhead * t ** 3;
  const yaw = Math.atan2(targetX - x, targetZ - z);
  const pitch = Math.atan2(height - chase.targetHeight, Math.hypot(targetX - x, targetZ - z));
  return { x, z, yaw, pitch, height: height + (track.routes ? track.profile(car.z, car.x).y : 0),
    fov: chase.fieldOfView - Math.sin(t * Math.PI) * 9 };
}

function finishCamera(car) {
  const age = Math.max(0, elapsed - raceStart - car.finishedAt);
  const shots = [[0, 6.4, 3.4], [-1.24, 9.5, 3.1], [-2.32, 12.5, 5.6], [1.12, 10.5, 6.6]];
  const index = reduceMotion.matches ? 1 : age / 3.25;
  const current = shots[Math.floor(index) % shots.length];
  const next = shots[(Math.floor(index) + 1) % shots.length];
  const blend = smooth(index % 1);
  const turn = next[0] - current[0];
  const bearing = car.camera.yaw + current[0] + Math.atan2(Math.sin(turn), Math.cos(turn)) * blend;
  const distance = current[1] + (next[1] - current[1]) * blend;
  const lift = current[2] + (next[2] - current[2]) * blend;
  const [targetX, targetY, targetZ] = track.surfacePoint(car.x, car.z, 0.65, car.roadRoute);
  const x = targetX - Math.sin(bearing) * distance;
  const z = targetZ - Math.cos(bearing) * distance;
  const height = Math.max(targetY + lift, track.surfacePoint(x, z, 1.15, car.roadRoute)[1]);
  return { x, z, height, yaw: bearing, pitch: Math.atan2(height - targetY, distance), fov: 54 };
}

function blurBoost(canvas, car, pixels) {
  if (!car || reduceMotion.matches || car.speed < 18 ||
      !(car.boostTime > 0 || car.powerTime > 0)) return;
  const [w, h] = pixels;
  const gutter = Math.round(w * 0.17);
  const shift = Math.max(2, Math.round(w * Math.min(0.015, car.speed * 0.00034)));
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (let pass = 1; pass <= 2; pass++) {
    const spread = shift * pass;
    ctx.globalAlpha = pass === 1 ? 0.24 : 0.13;
    ctx.drawImage(canvas, 0, 0, gutter, h, -spread, -spread, gutter, h + spread * 2);
    ctx.drawImage(canvas, w - gutter, 0, gutter, h, w - gutter + spread, -spread, gutter, h + spread * 2);
  }
  ctx.restore();
}

function draw(car, shot, externalView, renderTrack = track, renderScene = scene) {
  const track = renderTrack;
  const scene = renderScene;
  const target = car ?? externalView;
  const canvas = target?.canvas ?? courseFilm;
  const camera = car?.camera;
  ctx = target?.context ?? filmContext;
  const split = car && room.mode === 'play';
  const dpr = Math.min(devicePixelRatio || 1, split ? 1 : !car ? 1.25 : 1.75);
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  if (!width || !height) return;
  const pixels = [Math.round(width * dpr), Math.round(height * dpr)];
  if (canvas.width !== pixels[0] || canvas.height !== pixels[1]) {
    [canvas.width, canvas.height] = pixels;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const fov = shot ? shot.fov ?? 46 : chase.fieldOfView + camera.speed * chase.speedWidening + camera.finishZoom * 5;
  focal = height / (2 * Math.tan(fov * Math.PI / 360));
  halfWidth = width / 2;
  halfHeight = height / 2;
  frustumSide = halfWidth / focal;
  frustumNormal = Math.hypot(1, frustumSide);
  const distance = shot ? 0 : chaseDistance(camera);
  const pitch = shot ? shot.pitch : chasePitch(distance);
  const yaw = shot ? shot.yaw : camera.yaw;
  if (shot) {
    view = orientCamera(shot.x, shot.height, shot.z, yaw, pitch);
  } else if (track.elevated) {
    view = camera.view ?? elevatedView(track, car, distance, pitch);
  } else {
    const [x, y, z] = track.surfacePoint(camera.x - Math.sin(yaw) * distance,
      camera.z - Math.cos(yaw) * distance, chase.height);
    view = orientCamera(x, y, z, yaw, pitch);
  }

  const sky = ctx.createLinearGradient(0, 0, 0, height * 0.4);
  sky.addColorStop(0, scene.sky[0]);
  sky.addColorStop(1, scene.sky[1]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  const horizon = view.uy > 0.05 ? Math.max(-height, Math.min(height * 2, halfHeight + view.fy / view.uy * focal))
    : view.fy > 0 ? height * 2 : -height;
  for (let layer = 0; layer < 2; layer++) {
    ctx.beginPath();
    const ridge = horizon - height * scene.ridgeScale * (0.025 + (1 - layer) * 0.055);
    for (let i = -1; i <= 19; i++) {
      const x = i * width / 18;
      const y = ridge - height * scene.ridgeScale * (0.018 + Math.abs(Math.sin(i * 38.71 + layer * 2 + yaw * 2)) * 0.082);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.fillStyle = layer ? scene.ridge[1] : scene.ridge[0];
    ctx.fill();
  }
  ctx.fillStyle = scene.ground;
  if (horizon < height) ctx.fillRect(0, horizon, width, height - horizon);
  const location = [0, 0, 0];
  projected.length = 0;
  if (!depthInitialized) {
    depthInitialized = true;
    try { depthLayer = createDepthLayer(); } catch { depthLayer = null; }
  }
  const gpu = depthLayer?.available();
  const staticScene = gpu && !track.elevated ? scene : undefined;
  if (track.elevated) {
    visitVisibleFaces(scene.terrain, queueFace);
    visitVisibleFaces(scene.road, queueFace);
  } else if (!staticScene) {
    paint(scene.terrain);
    paint(scene.road, true);
  }
  const faces = [...scene.gantry];
  if (car && !car.flight && !track.elevated) {
    const surface = track.profile(car.z, car.x);
    const shadow = Array.from({ length: 14 }, (_, i) => {
      const angle = i * tau / 14;
      return surfaceOffset(car.x, surface, Math.cos(angle) * 1.45 * kartScale, 0.065,
        Math.sin(angle) * 1.65 * kartScale);
    });
    if (gpu) queueFace({ points: shadow, color: '#17282d', opacity: 0.4 });
    else polygon(shadow.map(point => cameraSpace(point)), '#17282d66');
  }
  if (target) {
    for (const rival of cars) {
      const position = track.surfacePoint(rival.x, rival.z, 0, rival.roadRoute);
      if (rival.flight) position[1] = rival.flight.y;
      const [x, , z] = cameraSpace(position, location);
      if (z < 1 || z > 104 || Math.abs(x) > z * frustumSide + 3) continue;
      if (rival === car || z < 45) drawTurbo(rival);
      faces.push(...(rival.mesh ??= carMesh(rival)));
      const shockAge = 4 - (rival.shockUntil - (elapsed - raceStart));
      if (rival.shockUntil && shockAge >= 0 && shockAge < 0.42) {
        faces.push(...lightningMesh(track.profile(rival.z, rival.x, rival.roadRoute), position, shockAge));
      }
    }
    const raceTime = elapsed - raceStart;
    for (const item of [...trackItems.boxes, ...trackItems.coins, ...trackItems.droppedCoins, ...trackItems.objects]) {
      if (item.collected || (item.availableAt > raceTime && item.availableAt > 0)) continue;
      if (item.type === 'coin' && (Math.abs(item.x - view.x) > 95 || Math.abs(item.z - view.z) > 95)) continue;
      const dropping = item.dropAt !== undefined && raceTime < item.landAt;
      const travel = dropping ? Math.max(0, (raceTime - item.dropAt) / (item.landAt - item.dropAt)) : 1;
      const worldX = dropping ? item.fromX + (item.x - item.fromX) * travel : item.x;
      const worldZ = dropping ? item.fromZ + (item.z - item.fromZ) * travel : item.z;
      const surface = track.profile(worldZ, worldX, item.route, item.index);
      const [x, , z] = cameraSpace(surface.point ?? [worldX, surface.y, surface.z], location);
      if (z < 0.5 || z > 90 || Math.abs(x) > z * frustumSide + 2.5) continue;
      const floating = item.type === 'box';
      const angle = floating || item.type === 'coin' ? elapsed * 1.9 + item.id : item.type === 'boomerang' ? elapsed * 18 : 0;
      const lift = dropping ? 1.65 * Math.sin(Math.PI * travel) : floating ? 1.48 + Math.sin(elapsed * 3.8 + item.id) * 0.18 :
        item.type === 'banana' && raceTime < item.landAt ? Math.sin(Math.PI * (item.landAt - raceTime) / 0.52) * 1.4 :
        item.type === 'blue' ? 0.6 : 0;
      const sin = Math.sin(angle);
      const cos = Math.cos(angle);
      for (const rise of item.double ? [-0.18, 1.25] : [0]) {
        for (const face of floating ? itemBoxMesh : item.type === 'coin' ? coinMesh : itemMeshes[item.type]) {
          const scale = item.double ? 0.84 : 1;
          faces.push({ ...face, points: face.points.map(([a, y, b]) =>
            surfaceOffset(worldX, surface, (a * cos + b * sin) * scale, y * scale + lift + rise,
              (b * cos - a * sin) * scale)) });
        }
      }
    }
    for (const wave of trackItems.effects) {
      const surface = track.profile(wave.z, wave.x, wave.route);
      if (wave.type === 'sphere') {
        const age = Math.max(0, Math.min(1, (raceTime - wave.born) / (wave.expires - wave.born)));
        const radius = wave.radius * (0.12 + 0.98 * (1 - (1 - age) ** 2));
        const center = surfaceOffset(wave.x, surface, 0, 0.8 + radius * 0.4, 0);
        const [x, y, z] = cameraSpace(center, location);
        if (z + radius < near || Math.abs(x) > z * frustumSide + radius * frustumNormal) continue;
        const inside = Math.hypot(x, y, z) < radius;
        const opacity = 0.68 * (1 - age) ** 1.3;
        for (const face of blueBlastMesh) {
          const points = face.points.map(([dx, dy, dz]) =>
            [center[0] + dx * radius, center[1] + dy * radius, center[2] + dz * radius]);
          faces.push({ ...face, opacity, points: inside ? points.reverse() : points });
        }
        continue;
      }
      const radius = wave.radius * (0.28 + (raceTime - wave.born) * 1.8);
      const point = (i, r) => surfaceOffset(wave.x, surface,
        r * Math.sin(i * tau / 18), 0.21 + (wave.lift ?? 0), r * Math.cos(i * tau / 18));
      for (let i = 0; i < 18; i++) {
        faces.push({ points: [point(i, radius), point(i + 1, radius), point(i + 1, radius - 0.26),
          point(i, radius - 0.26)], color: wave.color });
      }
    }
  }
  for (const tree of scene.trees) {
    const [x, , z] = cameraSpace([tree.x, tree.y ?? 0, tree.z], location);
    if (z > -6 && Math.abs(x) < 1.35 * Math.max(0, z) + 12) faces.push(...tree.mesh);
  }
  for (const prop of scene.props) {
    const [x, , z] = cameraSpace([prop.x, prop.y ?? 0, prop.z], location);
    if (z > -4 && z < prop.range && Math.abs(x) < z * frustumSide + prop.pad) faces.push(...prop.mesh);
  }
  for (const face of faces) queueFace(face);
  if (gpu && depthLayer.draw(projected, width, height, focal, ctx, pixels, staticScene, view)) {
    if (!shot) blurBoost(canvas, car, pixels);
    return;
  }
  if (staticScene) {
    paint(scene.terrain);
    paint(scene.road, true);
  }
  for (const face of projected) {
    let depth = 0;
    for (const point of face.points) depth += point[2];
    face.depth = depth / face.points.length;
  }
  projected.sort((a, b) => b.depth - a.depth);
  for (const face of projected) {
    const opacity = face.opacity ?? 1;
    if (ctx.globalAlpha !== opacity) ctx.globalAlpha = opacity;
    paintPolygon(face.points, face.color);
  }
  ctx.globalAlpha = 1;
  if (!shot) blurBoost(canvas, car, pixels);
}

function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

function itemIcon(item) {
  if (item.icon === 'eight') return '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M40 12c15 7 7 19-7 22-12 2-21 12-15 20 7 10 30 4 32-8 2-11-14-12-24-18-14-9 0-24 14-16Z" fill="none" stroke="#72dcff" stroke-width="8" stroke-linecap="round"/></svg>';
  if (item === itemInfo.blast) return boomBoxIcon;
  if (item.icon === 'coin') return coinIcon;
  if (item.icon === 'mushroom' || item === itemInfo.mushroom) return mushroomIcon;
  if (item.icon === 'shock') return shockIcon;
  if (item.icon === 'shell') return shellIcon;
  if (item.icon === 'ghost') return squidIcon;
  const powerIcon = powerIcons[item.icon];
  if (powerIcon) return `<svg viewBox="0 0 64 64" aria-hidden="true">${powerIcon}</svg>`;
  return item.icon === '◆' ? shellIcon : item.icon;
}

function rouletteFrame(roulette) {
  const time = Math.max(0, elapsed - raceStart - roulette.start);
  const steady = Math.max(0, roulette.end - roulette.start - 0.58);
  const slowing = Math.max(0, Math.min(0.58, time - steady));
  return Math.floor(Math.min(time, steady) * 23 + slowing * (23 - 17 * slowing / 1.16));
}

function hud() {
  const positions = standings(cars);
  const threats = [...trackItems.objects];
  for (const car of cars) {
    if (car.powerTime > 0 && car.power === 'bullet') threats.push({
      id: 'bullet-' + car.number, type: 'bullet', owner: car.number, x: car.x, z: car.z,
      vx: Math.sin(car.yaw) * car.speed, vz: Math.cos(car.yaw) * car.speed,
    });
  }
  for (const [index, car] of positions.entries()) {
    if (car.canvas) {
      if (car.speedLabel) setText(car.speedLabel, String(Math.round(Math.abs(car.speed) * 3.6)));
      if (car.surfaceLabel) setText(car.surfaceLabel, car.surface);
      if (car.surfaceLabel && car.hudColor !== car.surfaceColor) {
        car.hudColor = car.surfaceColor;
        car.surfaceLabel.style.color = car.surfaceColor;
      }
      if (!car.bot) setText(car.driverLabel, 'P' + car.number + (cpuDriving(car) ? ' · CPU' : ''));
      car.launchLabel.hidden = !car.launchResult || elapsed > raceStart + 1.2;
      if (!car.launchLabel.hidden) {
        car.launchLabel.dataset.result = car.launchResult;
        setText(car.launchLabel, car.launchResult === 'boost' ? 'BOOST START' : 'BURNOUT');
      }
      const raceTime = elapsed - raceStart;
      const ink = car.inkUntil - raceTime;
      const pendingInk = car.inkAt - raceTime;
      car.squidLayer.hidden = car.inkAt === 0 || pendingInk <= 0 || pendingInk > 1.02 || car.finishedAt !== null;
      car.inkLayer.hidden = car.inkAt === 0 || ink <= 0 || pendingInk > 0 || car.finishedAt !== null;
      if (!car.inkLayer.hidden) car.inkLayer.style.opacity = Math.min(0.94, ink * 0.83);
      const rush = Math.max(0, Math.min(0.67, (car.speed - roadTopSpeed - 1.8) * 0.09));
      car.fastLayer.hidden = rush === 0 || car.finishedAt !== null;
      if (rush) car.fastLayer.style.opacity = rush;
      setText(car.coinLabel, String(Math.min(car.coins, coinLimit)));
      const hideWarning = car.finishedAt !== null || car.wrongWayTime < 0.45;
      if (car.wrongWayLabel.hidden !== hideWarning) car.wrongWayLabel.hidden = hideWarning;
      const incoming = incomingThreat(car, threats);
      car.threatId = incoming ? incoming.type + '/' + incoming.id : null;
      car.rearWarning.hidden = !incoming;
      if (incoming) {
        const item = itemInfo[incoming.type];
        car.rearWarning.dataset.side = incoming.side;
        if (car.rearWarning.dataset.item !== incoming.type) {
          car.rearWarning.dataset.item = incoming.type;
          car.rearWarning.style.setProperty('--threat-color', item.color);
          car.rearWarning.firstElementChild.innerHTML = itemIcon(item);
        }
        setText(car.rearWarning.lastElementChild, item.label + (incoming.front ? ' ahead' : ' behind'));
      }
      setText(car.placeLabel, (index + 1) + (['st', 'nd', 'rd'][index] ?? 'th'));
      car.placeLabel.dataset.place = String(Math.min(index + 1, 4));
      setText(car.lapLabel, car.finishedAt === null ? (track.oneWay ? 'RUN ' +
        Math.min(100, Math.round(car.progress / track.finish * 100)) + '%' :
        'Lap ' + Math.min(track.laps, car.lap + 1) + '/' + track.laps) : 'Finished');
      for (const [slotNumber, element] of car.inventorySlots.entries()) {
        const slot = car.finishedAt === null ? car.inventoryItems[slotNumber] : null;
        const rolling = slot?.roulette;
        const badge = rolling ? itemChoices[(rouletteFrame(rolling) + slotNumber * 5) % itemChoices.length] :
          itemInfo[slot?.type];
        const count = !rolling && slot?.uses > 1 ? slot.uses : '';
        const label = badge?.label ?? '';
        if (slotNumber === 0 && car.goldUntil && label) {
          const remaining = Math.max(0, car.goldUntil - (elapsed - raceStart)) / goldenMushroomSeconds;
          element.style.setProperty('--item-time', String(remaining));
        } else if (element.style.getPropertyValue('--item-time')) {
          element.style.removeProperty('--item-time');
        }
        const display = label + count + Boolean(rolling);
        if (element.dataset.item !== display) {
          element.dataset.item = display;
          element.innerHTML = (badge ? itemIcon(badge) : '') + (count ? `<span>${count}</span>` : '');
          element.style.setProperty('--item-color', badge?.color ?? '');
          element.setAttribute('aria-label', rolling ? 'Rolling for item' :
            label ? label + (count ? ', ' + count + ' uses' : '') : slotNumber ? 'Empty reserve slot' : 'Empty active slot');
        }
      }
    }
    const [x, y] = track.mapPoint(car.x, car.z);
    const transform = `translate(${Math.max(5, Math.min(115, x))} ${Math.max(5, Math.min(95, y))})`;
    if (car.markerPosition !== transform) {
      car.markerPosition = transform;
      car.marker.setAttribute('transform', transform);
    }
  }
  const labels = positions.map(car => `P${car.number} · ${roster[car.character].short}${car.bot ? ' (CPU)' : ''}${car.finishedAt !== null ? ' · ' + car.finishedAt.toFixed(2) + ' s' : ''}`);
  if (labels.join('|') !== ranking.dataset.lines) {
    ranking.dataset.lines = labels.join('|');
    ranking.replaceChildren(...labels.map((label, i) => {
      const row = document.createElement('li');
      row.append(seatBadge(positions[i]), document.createTextNode(label.split(' · ').slice(1).join(' · ')));
      return row;
    }));
  }
  ranking.classList.add('places');
  const activeBoxes = trackItems.boxes.filter(box => box.availableAt <= Math.max(0, elapsed - raceStart));
  const markers = activeBoxes.map(box => box.id).join(',');
  if (markers !== pickupMarkers) {
    pickupMarkers = markers;
    mapPickups.replaceChildren(...activeBoxes.map(box => {
      const [x, y] = track.mapPoint(box.x, box.z);
      const marker = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      marker.setAttribute('cx', x);
      marker.setAttribute('cy', y);
      marker.setAttribute('r', '1.25');
      marker.setAttribute('fill', '#a7e8ff');
      return marker;
    }));
  }
}

function raceAudio() {
  if (!introCuePlayed) {
    introCuePlayed = true;
    audio.cue('cup');
  }
  const countdown = elapsed < countdownStart ? '' : elapsed < raceStart
    ? String(Math.ceil(raceStart - elapsed)) : elapsed < raceStart + 0.85 ? 'GO!' : '';
  if (countdownLabel.textContent !== countdown) {
    countdownLabel.textContent = countdown;
    if (countdown) audio.cue(countdown === 'GO!' ? 'go' : 'count');
  }
  const cues = new Set();
  const humans = cars.filter(car => !car.bot);
  for (const car of humans) {
    const previous = car.audioState;
    const rolling = car.inventoryItems.find(slot => slot.roulette)?.roulette;
    const roll = rolling ? Math.floor(rouletteFrame(rolling) / 2) : -1;
    if (car.itemBoxCount > (previous.boxes ?? 0)) cues.add('box');
    if (roll >= 0 && roll !== previous.roll) cues.add('roll');
    if (car.itemReadyCount > (previous.ready ?? 0)) cues.add('ready');
    if (car.coinTossAt > (previous.coinTossAt ?? -Infinity)) cues.add('coin-toss');
    else if (car.itemUseCount > (previous.uses ?? 0)) cues.add('use');
    if ((car.boostTime > 0 || car.powerTime > 0) && (!previous.boost || car.boostCount !== previous.boostCount)) {
      cues.add('boost');
    }
    if (car.speed > roadTopSpeed + 2 && elapsed > (previous.nextCheer ?? raceStart + 2) &&
        (car.boostTime > 0 || car.powerTime > 0) && Math.random() < 0.08) {
      cues.add(Math.random() < 0.5 ? 'yahoo' : 'hurray');
      previous.nextCheer = elapsed + 7 + Math.random() * 8;
    }
    if (car.driftDirection && elapsed > (previous.sparkAt ?? 0)) {
      cues.add('spark');
      previous.sparkAt = elapsed + 0.14 + Math.random() * 0.12;
    }
    if (car.spinTime > 0 && !previous.spin) cues.add('hit');
    if (car.trickCount > (previous.trickCount ?? 0)) cues.add('trick');
    if (car.chompAt > (previous.chompAt ?? -Infinity)) cues.add('chomp');
    const inking = car.inkAt > 0 && elapsed - raceStart >= car.inkAt && previous.inkAt !== car.inkAt;
    if (inking) cues.add('ink');
    if (car.coinCount > (previous.coins ?? 0)) cues.add('coin');
    if (car.shockCount > (previous.shockCount ?? 0) || car.shockUntil > (previous.shockUntil ?? 0)) cues.add('shock');
    if (car.threatId && elapsed > (previous.threatAt ?? 0)) {
      cues.add('incoming');
      previous.threatAt = elapsed + (car.threatId === previous.threatId ? 0.85 : 0.58);
    }
    if (car.wallContact && !previous.wall && elapsed - (previous.lastWall ?? -Infinity) > 0.3) {
      cues.add('wall');
      previous.lastWall = elapsed;
    }
    if (car.lineCrossings > (previous.lineCrossings ?? 0)) cues.add(car.finishedAt === null ? 'lap' : 'finish');
    Object.assign(previous, { boxes: car.itemBoxCount, ready: car.itemReadyCount, roll, uses: car.itemUseCount,
      trickCount: car.trickCount,
      chompAt: car.chompAt, inkAt: inking ? car.inkAt : previous.inkAt, coins: car.coinCount,
      shockCount: car.shockCount, shockUntil: car.shockUntil, threatId: car.threatId, lineCrossings: car.lineCrossings,
      coinTossAt: car.coinTossAt,
      boost: car.boostTime > 0 || car.powerTime > 0, boostCount: car.boostCount,
      spin: car.spinTime > 0, wall: car.wallContact, finished: car.finishedAt !== null });
  }
  for (const cue of cues) audio.cue(cue);
  const active = humans.find(car => car.finishedAt === null);
  audio.update(elapsed >= raceStart && showResultsAt === Infinity, elapsed >= flyoverSeconds ? active : undefined,
    active?.lap >= track.laps - 1, false, track.id);
}

function finishRace() {
  if (showResultsAt === Infinity && cars.every(car => car.finishedAt !== null)) {
    showResultsAt = elapsed + 3.4;
    audio.cue('fanfare');
  }
  if (elapsed >= showResultsAt && !hostRequest) {
    showResultsAt = elapsed + 1;
    host('results', { raceRound: room.round, times: cars.map(car => Math.round(car.finishedAt * 1000)) });
  }
}

function frame(now) {
  const dt = Math.min((now - lastFrame) / 1000, 0.12);
  lastFrame = now;
  if (room.phase === 'racing' && cars.length) {
    const step = 1 / 60;
    pendingTime += dt;
    while (pendingTime >= step) {
      elapsed += step;
      pendingTime -= step;
      if (elapsed >= countdownStart && elapsed - step < raceStart) {
        const remaining = raceStart - elapsed;
        for (const car of cars) {
          const keyboard = (car.keyboard || car.number === 1) && Boolean(down('w', 'arrowup'));
          const held = cpuDriving(car) ? remaining < (car.number % 5) * 0.51 :
            keyboard || (live && car.controls.throttle > 0);
          car.launchHold = held ? car.launchHold + step : 0;
          if (remaining <= 0) {
            car.launchResult = launchFromGrid(car);
            car.launchHold = 0;
          }
        }
      }
      if (elapsed > raceStart) {
        const raceTime = elapsed - raceStart;
        const leaderProgress = Math.max(...cars.map(car => car.progress));
        for (const car of cars) if (!cpuDriving(car)) applyRecovery(car);
        const starts = cars.map(({ x, z }) => [x, z]);
        for (const [index, car] of cars.entries()) {
          if (physics(car, step, catchUpFactor(track, car, leaderProgress, cars.length))) {
            starts[index] = [car.x, car.z];
          }
        }
        resolveKartCollisions(track, cars);
        for (const [index, car] of cars.entries()) {
          advanceProgress(track, car, ...starts[index], raceTime, step);
          if (car.canvas) followCamera(track, car, step);
        }
        const positions = standings(cars);
        for (const car of positions) {
          if (cpuDriving(car)) {
            car.fireQueued = false;
            car.lastShellShot = car.controls.shellShot ?? 0;
            car.lastReset = car.controls.resetRequest ?? 0;
            if (useBotItem(car, positions, raceTime)) {
              trackItems.use(car, raceTime, positions, ['banana', 'tripleBanana'].includes(car.inventoryItems[0].type));
            }
            continue;
          }
          const shot = car.controls.shellShot ?? 0;
          if (car.fireQueued || shot > car.lastShellShot) {
            const keyboardBrake = (car.keyboard || car.number === 1) && keys.has('shift');
            trackItems.use(car, raceTime, positions, car.controls.brake || keyboardBrake);
            car.fireQueued = false;
            car.lastShellShot = shot;
          }
        }
        trackItems.update(raceTime, positions, step);
      }
    }
    for (const car of cars) car.mesh = null;
    const flying = elapsed < flyoverSeconds;
    intro.hidden = !flying;
    views.hidden = flying;
    if (flying) {
      const half = flyoverSeconds / 2;
      const shot = scene.filmShots[elapsed < half ? 1 : 0];
      const phase = reduceMotion.matches ? 0.5 : smooth((elapsed % half) / half);
      draw(null, courseShot(shot, phase), introView);
    } else {
      const movingIn = elapsed < countdownStart && !reduceMotion.matches;
      for (const car of cars) if (car.canvas) {
        draw(car, car.finishedAt !== null ? finishCamera(car) : movingIn ? gridCamera(car) : undefined);
      }
    }
    hud();
    for (const car of cars) {
      if (car.resetButton && car.resetButton.hidden === car.canReset) car.resetButton.hidden = !car.canReset;
    }
    reportRecovery(now);
    finishRace();
    raceAudio();
  } else {
    panCourse(now);
    audio.update(false, undefined, false, room.phase !== 'results', room.phase === 'results' ? 'results' : undefined);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
