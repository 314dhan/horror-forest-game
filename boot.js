// Boot loader: reads ?map=, themes the overlay, loads the engine + chosen map.
const map = new URLSearchParams(location.search).get('map') === 'forest' ? 'forest' : 'backrooms';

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
const mod = await import(map === 'forest' ? './maps/forest.js' : './maps/backrooms.js');
runGame(map === 'forest' ? mod.forest : mod.backrooms);
