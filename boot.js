// Boot loader: reads ?map=, themes the overlay, loads the engine + chosen map.
const MAPS = ['forest', 'backrooms', 'koperasi', 'dapur'];
const req = new URLSearchParams(location.search).get('map');
const map = MAPS.includes(req) ? req : 'backrooms';

const T = {
  forest: {
    title: 'Whispering Pines — Forest Horror',
    h1: 'WHISPERING PINES',
    sub: 'Ten golden mushrooms glow beneath beacon lights. Gather them all.<br>But when night falls, <em>something wakes in the forest</em>.<br>You cannot fight it. You can only run — or hide in the bushes.',
    controls: 'MOUSE look · W A S D walk · SHIFT run (stamina) <br>C crouch &amp; hide in bushes · F flashlight · E collect mushroom',
    start: 'CLICK TO ENTER THE FOREST',
    daynight: '🌞 Day', icon: '🍄',
  },
  backrooms: {
    title: 'The Backrooms — Level 0',
    h1: 'THE BACKROOMS',
    sub: 'You noclipped into the endless yellow rooms. Ten cartons of almond water glow in the haze. Gather them all to escape.<br>But <em>something wanders these halls</em>.<br>You cannot fight it. You can only run — or hide in a dark alcove.',
    controls: 'MOUSE look · W A S D walk · SHIFT run (stamina) <br>C crouch &amp; hide in alcoves · F flashlight · E collect',
    start: 'CLICK TO ENTER THE BACKROOMS',
    daynight: '⚠ The Backrooms', icon: '🧃',
  },
  koperasi: {
    title: 'Koperasi Desa Merah Putih — After Hours',
    h1: 'KOPERASI DESA MERAH PUTIH',
    sub: 'The village co-op is locked for the night. Ten paket sembako glow beneath the buzzing fluorescents. Bag them all to roll up the shutter and escape.<br>But <em>something is browsing the aisles with you</em>.<br>You cannot fight it. You can only run — or hide behind the stacked sacks.',
    controls: 'MOUSE look · W A S D walk · SHIFT run (stamina) <br>C crouch &amp; hide behind sacks · F flashlight · E collect',
    start: 'CLICK TO ENTER THE STORE',
    daynight: '🛒 After hours', icon: '🛒',
  },
  dapur: {
    title: 'Dapur MBG — After Hours',
    h1: 'DAPUR MBG',
    sub: 'The free-nutrition catering kitchen was shut down and left to rot. Ten meal trays still glow on the line under dead fluorescents. Bag them all to force the loading-bay door and escape.<br>But <em>the cook never clocked out</em>.<br>You cannot fight it. You can only run — or hide behind the tray stacks.',
    controls: 'MOUSE look · W A S D walk · SHIFT run (stamina) <br>C crouch &amp; hide behind tray stacks · F flashlight · E collect',
    start: 'CLICK TO ENTER THE KITCHEN',
    daynight: '🍱 After hours', icon: '🍱',
  },
}[map];

document.title = T.title;
document.getElementById('title-h1').textContent = T.h1;
document.getElementById('title-sub').innerHTML = T.sub;
document.getElementById('title-controls').innerHTML = T.controls;
document.getElementById('title-start').textContent = T.start;
document.getElementById('daynight').textContent = T.daynight;
document.querySelector('#mushroom-count .icon').textContent = T.icon;
document.getElementById('btn-collect').textContent = T.icon;

const { runGame } = await import('./engine.js');
const mod = await import(`./maps/${map}.js`);
runGame(mod[map]);
