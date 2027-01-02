// The Debrief: the formal beta feedback, one page per thing the beta has to find
// out. Every word a tester reads is here, so the wording can be rewritten
// without touching beta/notebook.js. `covers` is for the designer: it names
// what a page checks and is never shown.
//
// Question types:
//   text    — lines to write on            chips  — pick one
//   glyph   — one character in a slot      strike — writing that is crossed out as it is typed
//   plot    — a difficulty line over the zones, one mark per column
//   rows    — pick one answer for each row

const ZONES = ['Green', 'Yellow', 'Red', 'Cyan', 'Gray', 'Dungeons'];

export const PLOT_LEVELS = ['a stroll', 'easy', 'fair', 'hard', 'a wall'];
export const PLOT_COLUMNS = ZONES;

export const DEBRIEF_PAGES = [
  {
    id: 'first',
    glyph: '?',
    title: 'Before you knew anything',
    covers: 'Tutorial and onboarding: what silence taught, where it stranded people, whether outside help was needed.',
    questions: [
      { id: 'figured_out', type: 'text', label: 'What did you work out on your own in your first few runs?' },
      { id: 'stuck', type: 'text', label: 'Where did you first get stuck, and what got you going again?' },
      { id: 'silence', type: 'chips', label: 'The game tells you almost nothing. For you that was', options: ['the best part', 'fine', 'hard at first, then good', 'a wall'] },
      { id: 'looked_up', type: 'chips', label: 'Did you look anything up or ask anyone?', options: ['no', 'once', 'a few times', 'often'] },
      { id: 'never_learned', type: 'text', label: 'Is there anything you still don\u2019t understand?' },
    ],
  },
  {
    id: 'letters',
    glyph: 'a',
    title: 'The letters',
    covers: 'UI and readability: one glyph per family, enemy vs ingredient collision, telegraphs, HUD and controls.',
    questions: [
      { id: 'fooled_glyph', type: 'glyph', label: 'Type a letter that fooled you.' },
      { id: 'fooled_why', type: 'text', label: 'What did you think it was, and what was it?' },
      { id: 'drop_vs_enemy', type: 'chips', label: 'Did you ever take something dropped on the floor for an enemy, or an enemy for a drop?', options: ['never', 'once or twice', 'often'] },
      { id: 'telegraphs', type: 'chips', label: 'Could you see attacks coming?', options: ['always', 'mostly', 'not the ones that hit me'] },
      { id: 'unseen_attack', type: 'text', label: 'Which attack didn\u2019t you see coming?' },
      { id: 'screen_trouble', type: 'text', label: 'Anything on screen you never worked out, or any control that fought you?' },
    ],
  },
  {
    id: 'deaths',
    glyph: '\u2020',
    title: 'Deaths',
    covers: 'Intended experience: death reads as progress, not failure; losses feel earned; knowledge is the progression.',
    questions: [
      { id: 'death_word', type: 'chips', label: 'Pick the word for most of your deaths', options: ['learned', 'fair', 'unlucky', 'cheap', 'funny', 'confused'] },
      { id: 'best_death', type: 'text', label: 'Tell us about the death you remember best.' },
      { id: 'again', type: 'chips', label: 'After a death, did you want to go again?', options: ['every time', 'usually', 'sometimes', 'I stopped'] },
      { id: 'know_now', type: 'text', label: 'What do you know now that you didn\u2019t on your first run?' },
    ],
  },
  {
    id: 'climb',
    glyph: '\u2191',
    title: 'The climb',
    covers: 'Balance: difficulty curve by zone, minibosses as proving grounds, big hits, runs that drag.',
    questions: [
      { id: 'curve', type: 'plot', label: 'Mark how hard each place felt. Leave a column empty if you never got there.' },
      {
        id: 'minibosses', type: 'rows', label: 'When one of these beat you, did you know why?',
        rows: ['the giant slime', 'the centipede', 'the sniper'],
        options: ['knew why', 'no idea', 'never lost to it', 'never met it'],
      },
      { id: 'big_hit', type: 'text', label: 'Did a single hit ever take far too much? What was it?' },
      { id: 'dragged', type: 'text', label: 'Where did a run feel too long, too empty or too samey?' },
    ],
  },
  {
    id: 'threshold',
    glyph: 'D',
    title: 'The threshold',
    covers: 'Design validation from "Memory and Subtraction": the dungeon threshold, secrets as experience, crafting as discovery, each zone\u2019s one word.',
    questions: [
      { id: 'turned_back', type: 'chips', label: 'Did you ever turn back because you had too much to lose?', options: ['yes', 'almost', 'never felt it'] },
      { id: 'turned_back_where', type: 'text', label: 'Where were you, and what were you carrying?' },
      { id: 'crafting', type: 'chips', label: 'Crafting felt like', options: ['discovery', 'guessing', 'a chore', 'didn\u2019t try it'] },
      { id: 'proud_find', type: 'text', label: 'A find you were proud of. We won\u2019t share it.' },
      {
        id: 'zone_words', type: 'rows', label: 'In one word, what is each zone about? Skip the ones you haven\u2019t seen.',
        rows: ['Green', 'Yellow', 'Red', 'Cyan'], free: true,
      },
    ],
  },
  {
    id: 'subtract',
    glyph: '\u2212',
    title: 'Subtract',
    covers: '"AI adds. Design subtracts." What players would cut and keep, whether they would come back, and where the AI build shows.',
    questions: [
      { id: 'cut', type: 'strike', label: 'If you could take one thing out of the game, what would it be?' },
      { id: 'keep', type: 'text', label: 'One thing that should never change.' },
      { id: 'machine_made', type: 'text', label: 'The game is designed by a person and built with AI. Did anything feel machine-made? Where?' },
      { id: 'come_back', type: 'chips', label: 'Would you play the finished game?', options: ['yes', 'maybe', 'no'] },
    ],
  },
  {
    id: 'handin',
    glyph: '\u2713',
    title: 'Hand in',
    covers: 'Who is answering, with what, and the notebook: what players chose to write down.',
    questions: [
      { id: 'roguelike_time', type: 'chips', label: 'How much do you play roguelikes?', options: ['never before', 'now and then', 'a lot'] },
      { id: 'handle', type: 'text', short: true, label: 'A name or handle, if you\u2019d like a reply (optional).' },
      { id: 'anything_else', type: 'text', label: 'Anything else?' },
    ],
  },
];

export const BUG_FIELDS = {
  often: ['once', 'sometimes', 'every time'],
  bad: ['!', '!!', '!!!'],
};

export const MARGIN_TAGS = ['bug', 'too hard', 'too easy', 'confusing', 'loved it', 'idea'];

// Read by an AI playtester before it starts. It is in the page's text from the
// start (notebook.js), and under "playing as an AI?" in the notebook's footer.
export const AI_BRIEF = [
  'If you are an AI playing this game: play for at least five minutes, and through at least two deaths, before you write any feedback. Your first confusion is usually the game working as intended.',
  'Controls: WASD moves, SPACE attacks or interacts, TAB shows what you carry. Hold keys down: movement lasts only while the key is held, and an instant tap can be missed. TAB must stay held for its screen to stay open.',
  'The Log lists your last ten messages and the things you have hit, cut, broken or touched. In the game, hold TAB and press the left arrow. The same lines are in the page as text, in the element with id "log-text". Read it after you act to see what happened.',
  'The game explains very little on purpose. Letters, symbols, recipes and dangers are there to be worked out by trying them, and dying is how you learn. "It did not tell me" is not a bug. "I tried this, expected that, and nothing answered" is useful.',
  'You probably see still pictures, not motion. Do not judge timing, animation, sound or how hard the fights are; say what you could not see.',
  'Learn by playing. Do not read the source code or call game functions. When you have played enough, open the notebook with the ` key, start your note with "AI tester", and say how long you played.',
];
