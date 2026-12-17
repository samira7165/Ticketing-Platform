export const adminRoles = {
  owner: { label: 'Owner', description: 'Manage every section and administrator account.' },
  operations: { label: 'Registration manager', description: 'Manage registration days, participants, and song requests.' },
  games: { label: 'Games manager', description: 'Manage games, leaderboards, and the game music library.' },
  contest: { label: 'Contest manager', description: 'Manage contest submissions, settings, and winners.' },
  content: { label: 'Content editor', description: 'Edit the line-up, event details, lyrics, and fan media templates and posters.' },
} as const;

export type AdminRole = keyof typeof adminRoles;
export type AdminPermission = Exclude<AdminRole, 'owner'> | 'accounts';

export function canAdmin(role: AdminRole, permission: AdminPermission) {
  return role === 'owner' || role === permission;
}

export type AdminAccount = { username: string; role: AdminRole; enabled: boolean };
