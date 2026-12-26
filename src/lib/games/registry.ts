// The games section (/game). Add a game here and it appears on the hub; each game owns /game/<id>.
// Future games (Beat Tap, Musical Memory, Concert Trivia) can reuse the music library (lib/music) and
// player sign-in (lib/player-auth) and follow the Guess the Song engine pattern (lib/games/guess).

export type GameEntry = {
  id: string;
  title: string;
  tagline: string;
  href: string;
  leaderboardHref?: string; // leave out for games without a leaderboard

  bg: string;
  fg: string;
  accent: string;
  badge: string;
  status: 'live' | 'soon';
};

export const GAMES: GameEntry[] = [
  {
    id: 'guess-the-song',
    title: 'Guess the Song',
    tagline: 'Hear a short clip and name the song before the timer runs out.',
    href: '/game/guess-the-song',
    leaderboardHref: '/game/guess-the-song/leaderboard',
    bg: 'var(--ink)', fg: 'var(--paper)', accent: 'var(--sun)', badge: '',
    status: 'live',
  },
  {
    id: 'finish-the-line',
    title: 'Finish the Line',
    tagline: 'Five lyrics, each missing its ending. Pick the right one before the clock runs out.',
    href: '/game/finish-the-line',
    leaderboardHref: '/game/finish-the-line/leaderboard',
    bg: 'var(--gp)', fg: 'var(--ink)', accent: 'var(--ink)', badge: 'Daily',
    status: 'live',
  },
  {
    id: 'sa-re-ga-run',
    title: 'Sargam Beat',
    tagline: 'Sing Sa, Re, Ga or Ma to raise and lower a ball through gaps in a scrolling obstacle course.',
    href: '/game/sa-re-ga-run',
    bg: 'var(--night)', fg: 'var(--paper)', accent: 'var(--sun)', badge: 'Uses your mic',
    status: 'live',
  },
  {
    id: 'beat-tap',
    title: 'Beat Tap',
    tagline: 'Tap along to the beat of the line-up. Coming soon.',
    href: '/game',
    leaderboardHref: '/game',
    bg: 'var(--sand)', fg: 'var(--ink)', accent: 'var(--ink)', badge: 'Soon',
    status: 'soon',
  },
];
