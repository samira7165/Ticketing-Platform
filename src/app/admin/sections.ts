export const adminSections = {
  overview: { title: 'Overview', href: '/admin' },
  participants: { title: 'Participants', href: '/admin/participants' },
  leaderboards: { title: 'Leaderboards', href: '/admin/leaderboards' },
  contest: { title: 'Music contest', href: '/admin/contest' },
  music: { title: 'Game music', href: '/admin/music' },
  games: { title: 'Game settings', href: '/admin/games' },
  content: { title: 'Site content', href: '/admin/content' },
} as const;

export type AdminSection = keyof typeof adminSections;
