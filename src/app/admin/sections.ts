import type { AdminPermission } from '@/lib/admin-roles';

export const adminSections = {
  overview: { title: 'Overview', href: '/admin', permission: 'operations' },
  participants: { title: 'Participants', href: '/admin/participants', permission: 'operations' },
  leaderboards: { title: 'Leaderboards', href: '/admin/leaderboards', permission: 'games' },
  contest: { title: 'Music contest', href: '/admin/contest', permission: 'contest' },
  music: { title: 'Game music', href: '/admin/music', permission: 'games' },
  games: { title: 'Game settings', href: '/admin/games', permission: 'games' },
  content: { title: 'Site content', href: '/admin/content', permission: 'content' },
  fan: { title: 'Fan media', href: '/admin/fan', permission: 'content' },
  moments: { title: 'Fan moments', href: '/admin/moments', permission: 'content' },
  accounts: { title: 'Admin accounts', href: '/admin/accounts', permission: 'accounts' },
} as const satisfies Record<string, { title: string; href: string; permission: AdminPermission }>;

export type AdminSection = keyof typeof adminSections;
