#!/usr/bin/env node
// Builds renders/review.html: one self-contained page for judging the rendered
// candidates by ear. Run after rendering templates/candidates/:
//   node tools/sfx-editor/make-review.mjs
// Verdicts are kept in the browser, keyed by the sound's content, so a sound
// that changes comes back unjudged and an unchanged one keeps its verdict.
//
// WAVs made elsewhere go in renders/incoming/ and are judged on the same page.
// The ones named death-<n> get a list of enemies to assign them to.
//
// Enemies without a death sound come first, each explained by enemy-deaths.mjs.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENEMIES, ZONE_SPAWN_TABLES } from '../../src/data/enemies.js';
import { ENEMY_DEATHS } from './enemy-deaths.mjs';
import { HIT_CUTS } from './pair-hits.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const TEMPLATES = join(HERE, 'templates/candidates');
const RENDERS = join(HERE, 'renders/candidates');
const AUDIO = join(HERE, '../../public/assets/audio');
const INCOMING = join(HERE, 'renders/incoming');

// Where each sound would play, shown beside its name.
const PLAYS = {
  death_burst: 'A dying enemy bursts into projectiles, after its death sound: Living Rock, Magma Slug, Frozen Construct, Glacier Crab',
  death_rattle: 'Rockwarden and Ice Golem shake before they burst', miniboss_fanfare: 'A miniboss is dead: after its death, before the cage drops',
  hit_humanoid: 'Goblins, Goblin Brute, Phalanx, Alchemist, Hag, Looter, Duelists, Miner, Sniper take damage',
  hit_6: 'Bat, Fire Bat', hit_9: 'Fire Elemental, Breeze Wisp', hit_11: 'Volt Spider, Mimic', hit_14: 'Thunder Hawk', hit_15: 'Frozen Construct',
  hit_17: 'Shaman, Hex Witch, Cryomancer, Wizard, Necromancer, Storm Caller', hit_19: 'Bomb', hit_23: 'Troll', hit_sea_snake: 'Sea Snake',
  craft: 'Fireplace, Press, Alchemy, Forge, Wizard', pickup: 'Alchemy, camp, Fountain, Pearl, Fairy',
  hit: 'Maze walls and traps', water_zap: 'Current through water', thunder: 'A lightning strike lands',
  craft_cycle: 'Cycling a crafting slot', player_hurt: 'The player takes damage',
  status_taken: 'Burn, poison, freeze, stun lands', heal: 'HP restored without a drink', heal_tick: 'HP coming back bit by bit: regen, a hot spring, healing grass. One tick; it repeats while the healing lasts', drink: 'Drinking a potion (c heals, d buffs)',
  eat: 'Eating food', melee_charge: 'Heavy melee windup', armor_break: "Hoardmaw's shell gives way",
  gun_shot: 'A gun fires', bow_release: 'An arrow is loosed', bomb_blast: 'A bomb explodes',
  shore_wave: 'Ocean: a wave comes in', tidal_wave_crash: 'Red Ocean: the Tidal Wave hits the west wall',
  enemy_windup: 'An enemy draws breath before a melee blow', enemy_escape: 'An enemy gets away',
  tongue: 'A tongue shoots out: Frog, Mire Toad, Mimic, Hoardmaw, the player as a frog', charon_toll: 'Charon takes one ingredient',
  cage_slam: "A Captive's cage lands", cage_break: "A Captive's cage breaks",
  gun_single: 'A single-shot gun', whip_fire: 'Ruby Whip', whip_ice: 'Sapphire Whip', whip_lightning: 'Topaz Whip', whip_poison: 'Emerald Whip',
  exits_unlock: 'The room is cleared', catch_fire: 'Something catches fire; in burning grass they overlap at uneven gaps', spell_cast: 'Any spell',
  fish_cast: 'The line is cast', fish_bite: 'A fish bites', shop_error: "Can't afford it",
  rock_explode: 'A boulder bursts', dialogue_open: 'Dialogue opens', dialogue_advance: 'Next line',
  menu_open: 'A menu opens (box stages at 0, 0.125, 0.25 s)', menu_close: 'A menu closes', menu_move: 'The cursor moves',
  menu_choose: 'A choice is made', dungeon_key_pickup: 'Simple Key taken',
  dungeon_key_use: 'Lock Block opens', pyramid_fill: 'One Slot named', pyramid_solve: 'All three named',
  crusher_slam: 'Crusher Lane lands', vault_switch: 'Vault switch', vault_wall_break: 'Vault wall breaks',
  storm_eye_mood_cyclone: 'Windup: a Cyclone is coming', storm_eye_mood_gale: 'Windup: a Gale is coming',
  storm_eye_mood_thundercloud: 'Windup: a Thundercloud is coming', storm_eye_mood_blackHole: 'Windup: a Black Hole is coming',
  storm_eye_channel: 'The attack begins: the eye turns white', storm_eye_calm: 'The wind dies: the eye can be hurt',
  storm_eye_phase: 'Next Boss Phase, at 66% and 33% HP', storm_eye_hit: 'The eye is hurt', storm_eye_ward: 'A blow or shot on the closed eye does nothing',
  storm_eye_strip: "The Cyclone tears the player's gear loose", storm_eye_catch: 'The Black Hole catches the player, then flings them',
  storm_wind_cyclone: 'One turn of the wind, repeated all through a Cyclone', storm_wind_gale: 'One gust, repeated all through a Gale',
  storm_wind_thundercloud: 'One roll of the cloud, repeated all through a Thundercloud', storm_wind_blackHole: 'One pull, repeated all through a Black Hole',
  spike_ball_spit: 'The Gale ends with a Spike Ball', spike_ball_knock: 'A melee blow knocks a Spike Ball', spike_ball_land: 'A Spike Ball bounces',
  spike_ball_charge: 'Lightning or live water charges a Spike Ball', spike_ball_boss_hit: 'A Spike Ball breaks the storm',
  boss_roar: 'The Hoardmaw wakes', boss_slam: 'Jaw slam, ambush snap, spitting the player out, its knockback', boss_breath: 'The Gold Breath curse lands, once, as phase 2 begins',
  boss_hit: 'The Hoardmaw takes damage, or its pile is struck', scale_ricochet: 'A shot glances off its shell; a coin knocked back ends Endurance',
  vault_key_pickup: 'Vault Key taken', vault_key_use: 'The Vault opens',
  puzzle_pulse: 'Compass Rose: a ring settles after a turn', puzzle_solve: 'Compass Rose solved: the Compass appears', compass_beep: 'The Compass finds something, with its ! overhead',
  maze_flood_panel: 'Maze: a Flood Panel is stepped on, the water starts or quickens', maze_rat_nest: 'Maze: a Rat Nest releases its rats',
  chi_buzz: 'X room: loops, louder as the player nears the hidden χ (played three times over here)',
  cavern_reveal: 'A bomb uncovers a hidden cavern door', cave_in: 'Red U room: the roof comes down', barricade_lift: 'A Barricade gives way',
  zenith_gather: 'Zenith: five motes fly to the center, 1.4 s', mist_take: 'The Gray mist closes in on the player, 5 s',
  bone_rise: 'Skeletons get back up, the dead rise', divider_shatter: 'Cursed Run: the Graveyard Divider breaks as REST gives way',
  armor_splinter: 'Worn Bone armor breaks (SPLINTER)', jeweler_drink: 'The parched Jeweler drinks', bandage: 'Wrapping a Bandage',
  attuned_phrase: 'The Attuned plays to an enemy, every 3 s in a fight', ricochet: 'A shot, Boomerang or boulder bounces',
  enemy_hit: 'Any enemy without a hit of its own, and every companion',
  punch_swing: 'A Punch that meets nothing', punch_hit: 'A Punch lands', spear_thrust: 'A spear is thrust', axe_swing: 'An axe or pickaxe is swung',
  hammer_impact: 'The Crystal Maul\'s charged blow', hammer_swing: 'An ordinary hammer swing coming down, every time', hit_blocked: 'A shield, armor or a staff stops a blow or shot', shot_wall: 'An arrow or bullet ends in a wall',
  low_hp: 'Once, as HP drops low', mana_empty: 'A gem wand fired without the mana for it', room_exit: 'Walking through an exit: three steps',
  tree_chop: 'An axe strikes a Tree', rock_mine: 'A pickaxe or hammer strikes a Rock', grass_cut: 'Tall Grass is cut, often several blades at once',
  wood_break: 'A Crate or Barrel breaks', crystal_break: 'A Crystal breaks', enemy_strike: 'An enemy without a weapon attacks, after its windup',
  charge_wall: 'A charging enemy runs into a wall or Tree and is stunned', thief_steal: 'A Rat takes coins, a Monkey raids the satchel',
  // Boss durations here are real seconds; the bosses' own are written in double-seconds.
  goo_dragon_burst: 'The middle head belches a cone of five shots, no windup, every 1.75 s', goo_dragon_spray: 'Phase 2: three goo blobs shot fast at the player',
  goo_head_lunge: 'A side head lunges, half a second at most', goo_head_grab: 'A side head catches the player and holds on for a second',
  goo_head_free: 'Phase 3: a side head tears loose. One roar for each head still alive, one after the other', goo_head_spit: 'A loose head spits, each of the two every 1.5 s',
  ancient_shell_roll: 'One turn of the rolling shell, repeated while it rolls', ancient_shell_bounce: 'The rolling shell strikes a wall; in phase 2 rocks fly off',
  ancient_shell_head: 'The shell has stopped: the head comes out and draws breath, 0.5 s before the flame', ancient_shell_flame: 'One gust of the flame stream, repeated: 1 s in phase 1, 2.5 s in phase 2',
  ancient_shell_flip: 'Phase 2, at half HP: the shell is thrown onto its back, once',
  frosted_maw_ice_shot: 'One shot of the ice stream: five of them, 0.8 s apart', frosted_maw_leap: 'It leaves the water and comes down, 0.6 s: the hammer lands as this ends',
  frosted_maw_hammer: 'The hammer lands and the wave crosses the lake, breaking the ice', frosted_maw_freeze_over: 'Phase 2 begins: the hammer lands and the whole lake freezes, once',
  frosted_maw_breach_warning: 'It waits under the ice beneath the player, 1.2 s: the Breach comes as this ends', frosted_maw_breach: 'It crashes up through the ice',
  frosted_maw_surface: 'Phase 1: it rises out of the water',
  ice_tinkle: 'One turn, repeated under an ice shot for as long as it flies. A name ending in 2 is the same take with three shots in the air',
};
// Sounds the game loops, repeated here so the seam can be heard.
const LOOPS = { chi_buzz: 3, ancient_shell_roll: 6, ancient_shell_flame: 3, ice_tinkle: 4 };
// The part of full volume a sound would play at in the game. Rendered files all
// peak at the same level, so a quiet sound is quiet here, not in its template.
const VOLUMES = { miniboss_fanfare: 0.8, catch_fire: 0.35, enemy_escape: 0.35, shore_wave: 0.3, tidal_wave_crash: 0.9, thunder: 0.7, water_zap: 0.4, enemy_windup: 0.5, charon_toll: 0.4, menu_open: 0.35, menu_move: 0.5, menu_choose: 0.5, menu_close: 0.5,
  storm_eye_mood_cyclone: 0.6, storm_eye_mood_gale: 0.6, storm_eye_mood_thundercloud: 0.6, storm_eye_mood_blackHole: 0.6,
  storm_eye_channel: 0.7, storm_eye_calm: 0.6, storm_eye_ward: 0.35,
  storm_wind_cyclone: 0.2, storm_wind_gale: 0.25, storm_wind_thundercloud: 0.3, storm_wind_blackHole: 0.25,
  spike_ball_spit: 0.6, spike_ball_knock: 0.8, spike_ball_land: 0.35, spike_ball_charge: 0.5,
  boss_hit: 0.6, scale_ricochet: 0.45, puzzle_pulse: 0.5, compass_beep: 0.4, chi_buzz: 0.35, barricade_lift: 0.7, zenith_gather: 0.3, mist_take: 0.6, bone_rise: 0.5,
  jeweler_drink: 0.5, bandage: 0.4, attuned_phrase: 0.35, ricochet: 0.4, enemy_hit: 0.6,
  punch_swing: 0.35, punch_hit: 0.6, spear_thrust: 0.5, axe_swing: 0.55, hammer_impact: 0.8, hammer_swing: 0.5, hit_blocked: 0.6, shot_wall: 0.3, heal: 0.5, heal_tick: 0.25, low_hp: 0.6, mana_empty: 0.45,
  room_exit: 0.35, tree_chop: 0.55, rock_mine: 0.55, grass_cut: 0.25, wood_break: 0.6, crystal_break: 0.5, enemy_strike: 0.45, charge_wall: 0.7, thief_steal: 0.6,
  goo_dragon_burst: 0.7, goo_dragon_spray: 0.65, goo_head_lunge: 0.55, goo_head_grab: 0.7, goo_head_free: 0.9, goo_head_spit: 0.4,
  ancient_shell_roll: 0.3, ancient_shell_bounce: 0.6, ancient_shell_head: 0.7, ancient_shell_flame: 0.45, ancient_shell_flip: 0.9,
  frosted_maw_ice_shot: 0.45, frosted_maw_leap: 0.65, frosted_maw_hammer: 0.9, frosted_maw_freeze_over: 0.9, frosted_maw_breach_warning: 0.6, frosted_maw_breach: 1, frosted_maw_surface: 0.6, ice_tinkle: 0.1 };
// The noise files made in the same session as the deaths.
const WAVE_SOURCES = new Set(['death-26', 'death-27', 'death-28', 'death-29']);
// The death made of two sounds (AudioSystem.loadGameplaySFX).
const DEATH_FILES = { death_phalanx: ['death_12', 'death_21'] };
// The volume an enemy's hit plays at (hitSound.js), under its death's.
const HIT_VOLUME = 0.6;
const GROUPS = ['goo_dragon', 'ancient_shell', 'frosted_maw', 'hoardmaw', 'wayfinding', 'enemies', 'hits', 'waves', 'broken', 'player', 'weapons', 'world', 'interface', 'dungeon', 'storm'];
const TITLES = { hits: 'Enemy hits', enemies: 'Enemy deaths', deaths: 'Enemy deaths: pick the enemies each one suits', waves: 'Waves: your four, then iterations on them', broken: 'Broken names (section B)', player: 'Player', weapons: 'Weapons', world: 'World', interface: 'Interface', dungeon: 'Dungeon and Vault', storm: 'Storm Eye and Spike Balls', hoardmaw: 'Hoardmaw (Green Dungeon Boss)', goo_dragon: 'Goo Dragon (Green boss)', ancient_shell: 'Ancient Shell (Red boss)', frosted_maw: 'Frosted Maw (Cyan boss)', wayfinding: 'Puzzles, maze and wayfinding' };

const sounds = [];
const add = (group, file, extra = {}) => {
  const name = basename(file, '.wav');
  addWav(group, name, repeated(readFileSync(file), LOOPS[name.replace(/-[a-z]\d*$/, '')] ?? 1), extra);
};
// A WAV (44-byte header) with its samples played several times over.
const repeated = (wav, times) => {
  if (times === 1) return wav;
  const out = Buffer.concat([wav.subarray(0, 44), ...Array(times).fill(wav.subarray(44))]);
  out.writeUInt32LE(out.length - 8, 4);
  out.writeUInt32LE(out.length - 44, 40);
  return out;
};
const addWav = (group, name, wav, extra) => {
  const event = name.replace(/-[a-z]\d*$/, '');
  sounds.push({ group, name, event, plays: PLAYS[event] || '', volume: VOLUMES[event] ?? (event.startsWith('hit_') ? HIT_VOLUME : 1), id: name + ':' + createHash('sha1').update(wav).digest('hex').slice(0, 10), wav: wav.toString('base64'), ...extra });
};
// An approved sound lowered by playing it slower: only the header's rates change.
const slowed = (wav, rate) => {
  const out = Buffer.from(wav);
  out.writeUInt32LE(Math.round(wav.readUInt32LE(24) * rate), 24);
  out.writeUInt32LE(Math.round(wav.readUInt32LE(24) * rate) * wav.readUInt16LE(32), 28);
  return out;
};
const about = [];
for (const { family, enemies } of ENEMY_DEATHS) {
  enemies.forEach(({ key, slug, does, doubt, takes }, i) => {
    const { name, displayChar, color, hp, mass, speed } = ENEMIES[key];
    about.push({ key, name, glyph: displayChar || key, color, stats: `${hp} HP · mass ${mass ?? 1} · speed ${speed}`, does, doubt, family: i ? '' : family });
    for (const [letter, { from, rate, why }] of Object.entries(takes)) {
      const take = `${slug}-${letter}`;
      const extra = { enemy: key, plays: why };
      if (from) addWav('enemies', take, slowed(readFileSync(join(AUDIO, `sfx-death-${from}.wav`)), rate), extra);
      else if (existsSync(join(RENDERS, take + '.wav'))) add('enemies', join(RENDERS, take + '.wav'), extra);
      else console.warn('not rendered: enemies/' + take);
    }
  });
}
if (existsSync(INCOMING)) {
  const PASSED_OVER = ['death-3.wav']; // left unjudged twice, which means no
  const files = readdirSync(INCOMING).filter(f => f.endsWith('.wav') && !PASSED_OVER.includes(f)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const isWave = f => WAVE_SOURCES.has(basename(f, '.wav'));
  for (const f of files) if (!isWave(f)) add('deaths', join(INCOMING, f));
  for (const f of files) if (isWave(f)) add('waves', join(INCOMING, f));
}
for (const [n, [, , takes]] of Object.entries(HIT_CUTS)) {
  const whose = Object.values(ENEMIES).filter(e => [e.sfx?.death, e.sfx?.burst].flatMap(d => DEATH_FILES[d] ?? d).includes(`death_${n.replaceAll('-', '_')}`)).map(e => e.name);
  for (let take = 1; take <= takes; take++) addWav('hits', `hit-${n}-${take}`, readFileSync(join(AUDIO, `sfx-hit-${n}-${take}.wav`)), { plays: whose.join(', '), volume: HIT_VOLUME });
}
for (const group of GROUPS) {
  const dir = join(TEMPLATES, group);
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
    if (sounds.some(x => x.name === basename(f, '.json'))) continue; // listed under its enemy
    const wav = join(RENDERS, f.replace(/json$/, 'wav'));
    if (existsSync(wav)) add(group, wav); else console.warn('not rendered: ' + group + '/' + f);
  }
}

// Enemies in the order the player meets them: by the first zone that spawns
// each, then by depth. The rest (summoned, interior-only) come last.
const enemies = [];
const listed = new Set(['@']); // the Training Dummy doesn't die
const list = (key, zone) => {
  const data = ENEMIES[key];
  if (!data || listed.has(key)) return;
  listed.add(key);
  enemies.push({ key, zone, name: data.name, glyph: data.displayChar || key, color: data.color, hp: data.hp, has: !!data.sfx?.death });
};
for (const [zone, bands] of Object.entries(ZONE_SPAWN_TABLES)) {
  for (const depth of Object.keys(bands).map(Number).sort((a, b) => a - b)) bands[depth].forEach(key => list(key, zone));
}
Object.keys(ENEMIES).forEach(key => list(key, 'elsewhere'));

const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sound review</title>
<style>
:root{color-scheme:dark;--bg:#111;--fg:#ddd;--dim:#8a8a8a;--line:#2a2a2a;--ok:#6c6;--edit:#dc5;--no:#e66}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.4 ui-monospace,Menlo,monospace}
header{position:sticky;top:0;z-index:1;background:#181818;border-bottom:1px solid var(--line);padding:10px 16px;display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center}
main{max-width:1060px;margin:0 auto;padding:0 16px 60px}h2{font-size:14px;color:var(--dim);margin:26px 0 6px;font-weight:normal}
.row{display:grid;grid-template-columns:44px minmax(180px,1fr) auto minmax(180px,1fr);gap:12px;align-items:center;padding:6px 8px;border-left:4px solid transparent;border-bottom:1px solid var(--line)}
.row.cur{background:#1f2430}.row[data-v=approve]{border-left-color:var(--ok)}.row[data-v=edit]{border-left-color:var(--edit)}.row[data-v=decline]{border-left-color:var(--no)}
.row small{display:block;color:var(--dim)}button,input,select{font:inherit;color:inherit;background:#222;border:1px solid #3a3a3a;border-radius:4px;padding:5px 10px}
button{cursor:pointer}button:hover{background:#2c2c2c}button:focus-visible,input:focus-visible{outline:2px solid #7af}
.on[data-k=approve]{background:var(--ok);color:#000}.on[data-k=edit]{background:var(--edit);color:#000}.on[data-k=decline]{background:var(--no);color:#000}
.row input{width:100%}#keys{color:var(--dim);font-size:12px;flex-basis:100%}#count{min-width:27ch}input[type=range]{padding:0}
.pick{margin-top:4px;display:flex;flex-wrap:wrap;gap:4px;align-items:center}.pick select{max-width:200px;padding:3px 6px}.chip{padding:2px 7px}
.who{margin:26px 0 4px;padding:0 8px;max-width:86ch}.who h3{font-size:15px;margin:0 0 4px}.who h3 span{color:var(--dim);font-weight:normal;font-size:12px}.who p{margin:2px 0}.who p b{color:var(--dim);font-weight:normal}.who input{width:100%;margin-top:6px}.fam{color:var(--edit);margin:34px 8px 0}
#left{color:var(--dim);font-size:12px;margin:4px 8px 10px}#left summary{cursor:pointer}
@media(max-width:760px){.row{grid-template-columns:44px 1fr}.row>:nth-child(n+3){grid-column:1/-1}}
</style></head><body>
<header><b>Sound review</b><span id="count" aria-live="polite"></span>
<label>Show <select id="show"><option value="all">all</option><option value="none">not judged</option><option value="approve">approved</option><option value="edit">keep for edits</option><option value="decline">declined</option></select></label>
<label>Volume <input id="vol" type="range" min="0" max="1" step=".05" value=".5"></label>
<button id="copy">Copy results</button><button id="save">Save results file</button><span id="msg" aria-live="polite"></span>
<span id="keys">↑ ↓ move and play · Space play again · 1 approve · 2 keep for edits · 3 decline · N note (Enter to leave it) · E pick an enemy</span></header>
<main id="list"></main>
<script>
const SOUNDS=${JSON.stringify(sounds)},TITLES=${JSON.stringify(TITLES)},ENEMIES=${JSON.stringify(enemies).replace(/</g, '\\u003c')},ABOUT=${JSON.stringify(about).replace(/</g, '\\u003c')};
const LABEL={approve:'Approve',edit:'Keep for edits',decline:'Decline'},KEY='sfx-review';
let state={};try{state=JSON.parse(localStorage.getItem(KEY))||{}}catch{}
let cur=0,audio=null;const $=id=>document.getElementById(id),rows=[];
const keep=()=>{try{localStorage.setItem(KEY,JSON.stringify(state))}catch{$('msg').textContent='This browser is not keeping your choices: save the results file before closing.'}};
const get=s=>state[s.id]||(state[s.id]={v:'',note:''});
function play(i){if(audio)audio.pause();audio=new Audio('data:audio/wav;base64,'+SOUNDS[i].wav);audio.volume=+$('vol').value*SOUNDS[i].volume;audio.play().catch(()=>{})}
function select(i,sound){if(rows[cur])rows[cur].classList.remove('cur');cur=i;rows[i].classList.add('cur');rows[i].scrollIntoView({block:'center'});if(sound)play(i)}
function visible(i){return !rows[i].hidden}
function step(d){for(let i=cur+d;i>=0&&i<SOUNDS.length;i+=d)if(visible(i))return select(i,true)}
function judge(i,v){const st=get(SOUNDS[i]);st.v=st.v===v?'':v;keep();paint(i);count()}
function paint(i){const v=get(SOUNDS[i]).v;rows[i].dataset.v=v;rows[i].querySelectorAll('[data-k]').forEach(b=>{b.classList.toggle('on',b.dataset.k===v);b.setAttribute('aria-pressed',b.dataset.k===v)})}
const deaths=()=>SOUNDS.filter(s=>s.group==='deaths');
const soundsOf=key=>deaths().filter(s=>(get(s).enemies||[]).includes(key));
// Assigned enemies are chips (press one to take it off); the list shows which sounds an enemy already has.
function paintPick(i){const box=rows[i].querySelector('.pick');if(!box)return;const st=get(SOUNDS[i]),mine=st.enemies||[];box.textContent='';
const sel=document.createElement('select');sel.setAttribute('aria-label','Enemy for '+SOUNDS[i].name);sel.append(new Option('+ enemy',''));
for(const zone of [...new Set(ENEMIES.map(e=>e.zone))]){const og=document.createElement('optgroup');og.label=zone;ENEMIES.filter(e=>e.zone===zone).forEach(e=>{const has=soundsOf(e.key).map(s=>s.name.slice(6));const o=new Option(e.glyph+'  '+e.name+' · '+e.hp+' HP'+(has.length?' ← '+has.join(', '):e.has?' (has its own today)':''),e.key);o.disabled=mine.includes(e.key);og.append(o)});sel.append(og)}
sel.onfocus=()=>{if(cur!==i)select(i)};
sel.onchange=()=>{st.enemies=[...mine,sel.value];if(!st.v)st.v='approve';keep();paint(i);count();repick()};
box.append(sel);mine.forEach(key=>{const e=ENEMIES.find(e=>e.key===key);if(!e)return;const b=document.createElement('button');b.className='chip';b.setAttribute('aria-label','Remove '+e.name);const g=document.createElement('b');g.textContent=e.glyph;g.style.color=e.color;b.append(g,' '+e.name+' ×');b.onclick=()=>{st.enemies=mine.filter(k=>k!==key);keep();repick()};box.append(b)})}
function repick(){SOUNDS.forEach((s,i)=>paintPick(i));const el=$('left');if(!el)return;const none=ENEMIES.filter(e=>!soundsOf(e.key).length&&!e.has);el.querySelector('summary').textContent=none.length+' enemies still without a death sound';el.querySelector('div').textContent=none.map(e=>e.glyph+' '+e.name).join(' · ')}
function count(){const n={approve:0,edit:0,decline:0};let left=0;SOUNDS.forEach(s=>{const v=get(s).v;v?n[v]++:left++});$('count').textContent=left+' left · '+n.approve+' approved · '+n.edit+' edits · '+n.decline+' declined'}
function filter(){const f=$('show').value;SOUNDS.forEach((s,i)=>{const v=get(s).v;rows[i].hidden=!(f==='all'||(f==='none'?!v:v===f));rows[i].style.display=rows[i].hidden?'none':''});
document.querySelectorAll('h2').forEach(h=>h.hidden=!SOUNDS.some((s,i)=>s.group===h.dataset.g&&visible(i)));
document.querySelectorAll('.who').forEach(w=>w.hidden=!SOUNDS.some((s,i)=>s.enemy===w.dataset.e&&visible(i)))}
// What an enemy is, above its candidates, with a note of its own.
function who(a){const w=document.createElement('section');w.className='who';w.dataset.e=a.key;const el=(t,x,p=w)=>{const e=document.createElement(t);e.textContent=x;p.append(e);return e};
if(a.family)el('p',a.family).className='fam';const h=el('h3','');const g=el('b',a.glyph+' ',h);g.style.color=a.color;h.append(a.name+' ');el('span',a.stats,h);
for(const [k,t] of [['Does: ',a.does],['Uncertain: ',a.doubt]]){const p=el('p','');el('b',k,p);p.append(t)}
const n=el('input','');n.placeholder='Notes on the enemy itself';n.setAttribute('aria-label','Notes on '+a.name);const st=get({id:'enemy:'+a.key});n.value=st.note;n.oninput=()=>{st.note=n.value;keep()};n.onkeydown=e=>{if(e.key==='Enter'||e.key==='Escape')n.blur();e.stopPropagation()};$('list').append(w)}
function results(){const out=['# Sound review results'];for(const v of ['approve','edit','decline','']){const l=SOUNDS.filter(s=>get(s).v===v&&(v||get(s).note));if(!l.length)continue;out.push('','## '+(LABEL[v]||'Not judged, with a note'));l.forEach(s=>out.push('- '+s.name+((get(s).enemies||[]).length?' → '+get(s).enemies.map(k=>{const e=ENEMIES.find(e=>e.key===k);return e?e.name+' ['+k+']':k}).join(', '):'')+(get(s).note?': '+get(s).note:'')))}
const said=ABOUT.filter(a=>get({id:'enemy:'+a.key}).note);if(said.length)out.push('','## Notes on enemies',...said.map(a=>'- '+a.name+' ['+a.key+']: '+get({id:'enemy:'+a.key}).note));
const left=SOUNDS.filter(s=>!get(s).v).length;out.push('',left+' not judged');return out.join('\\n')+'\\n'}
let g='';SOUNDS.forEach((s,i)=>{if(s.group!==g){g=s.group;const h=document.createElement('h2');h.textContent=TITLES[g];h.dataset.g=g;$('list').append(h);if(g==='deaths'){const d=document.createElement('details');d.id='left';d.append(document.createElement('summary'),document.createElement('div'));$('list').append(d)}}
if(s.enemy&&s.enemy!==SOUNDS[i-1]?.enemy)who(ABOUT.find(a=>a.key===s.enemy));
const r=document.createElement('div');r.className='row';r.innerHTML='<button aria-label="Play '+s.name+'">▶</button><div>'+s.name+'<small></small></div><div>'+Object.keys(LABEL).map(k=>'<button data-k="'+k+'">'+LABEL[k]+'</button>').join(' ')+'</div><input placeholder="Notes" aria-label="Notes for '+s.name+'">';
r.querySelector('small').textContent=s.plays;if(s.group==='deaths'){const p=document.createElement('div');p.className='pick';r.children[1].append(p)}const inp=r.querySelector('input');inp.value=get(s).note;inp.oninput=()=>{get(s).note=inp.value;keep()};inp.onfocus=()=>{if(cur!==i)select(i)};
inp.onkeydown=e=>{if(e.key==='Enter'||e.key==='Escape')inp.blur();e.stopPropagation()};
r.firstChild.onclick=e=>{select(i,true);e.currentTarget.blur()};r.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{select(i);judge(i,b.dataset.k);b.blur()});rows.push(r);$('list').append(r);paint(i)});
$('show').onchange=e=>{filter();e.target.blur()};
$('copy').onclick=async()=>{let ok=true;try{await navigator.clipboard.writeText(results())}catch{const t=document.createElement('textarea');t.value=results();document.body.append(t);t.select();ok=document.execCommand('copy');t.remove()}$('msg').textContent=ok?'Copied. Paste it to Claude.':'Copy failed: use the results file.'};
$('save').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([results()],{type:'text/markdown'}));a.download='sound-review-results.md';a.click();$('msg').textContent='Saved to your downloads.'};
document.addEventListener('keydown',e=>{if(e.metaKey||e.ctrlKey||e.altKey||/^(INPUT|SELECT|BUTTON)$/.test(e.target.tagName))return;const k=e.key;
if(k==='ArrowDown')step(1);else if(k==='ArrowUp')step(-1);else if(k===' ')play(cur);else if('123'.includes(k))judge(cur,Object.keys(LABEL)[k-1]);else if(k==='n'||k==='N')rows[cur].querySelector('input').focus();else if(k==='e'||k==='E')rows[cur].querySelector('.pick select')?.focus();else return;e.preventDefault()});
count();repick();
// A later round opens on what is still to judge.
if(SOUNDS.some(s=>get(s).v)){$('show').value='none';filter()}
const first=rows.findIndex(r=>!r.hidden);if(first>=0)select(first);
</script></body></html>
`;
const out = join(HERE, 'renders/review.html');
writeFileSync(out, html);
console.log(`${sounds.length} sounds -> ${out}`);
