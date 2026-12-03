// The games section (/game). Add a game here and it appears on the hub; each game owns /game/<id>.
// Future games (Beat Tap, Musical Memory, Concert Trivia) can reuse the music library (lib/music) and
// player sign-in (lib/player-auth) and follow the Guess the Song engine pattern (lib/games/guess).

export type GameEntry = {
  id: string;
  title: string;
  tagline: string;
  href: string;
  leaderboardHref: string;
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
    tagline: 'Think you know your music? Listen, guess and prove it!',
    href: '/game/guess-the-song',
    leaderboardHref: '/game/guess-the-song/leaderboard',
    bg: 'var(--ink)', fg: 'var(--paper)', accent: 'var(--sun)', badge: 'New',
    status: 'live',
  },
  {
    id: 'finish-the-line',
    title: 'Finish the Line',
    tagline: 'Five lyrics, each missing its ending. Pick the right one before the clock runs out.',
    href: '/game/finish-the-line',
    leaderboardHref: '/game/finish-the-line/leaderboard',
    bg: 'var(--indigo)', fg: 'var(--paper)', accent: 'var(--go)', badge: 'Daily',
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
