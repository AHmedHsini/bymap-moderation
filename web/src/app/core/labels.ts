import type { Action, AuthorStatus, PlanLine, PostStatus, Reason, Role, Status } from './models';

export const REASONS: Record<Reason, string> = {
  spam: 'Spam',
  scam: 'Arnaque',
  hate: 'Contenu haineux',
  other: 'Autre',
};
export const STATUSES: Record<Status, string> = { open: 'Ouvert', closed: 'Clos' };
export const ACTIONS: Record<Action, string> = {
  dismiss: 'Classer sans suite',
  remove_post: 'Retirer la publication',
  warn_author: 'Avertir l’auteur',
  suspend_author: 'Suspendre l’auteur',
};
export const POST_STATUSES: Record<PostStatus, string> = {
  published: 'publiée',
  removed: 'retirée',
};
export const AUTHOR_STATUSES: Record<AuthorStatus, string> = {
  active: 'actif',
  warned: 'averti',
  suspended: 'suspendu',
};
export const ROLES: Record<Role, string> = { admin: 'Administrateur', moderator: 'Modérateur' };

export const DELAYS: Record<PlanLine['delay'], string> = {
  none: 'À l’heure',
  quiet_hours: 'Heures calmes',
  cap: 'Plafond de 2 par 24 h',
};

const relative = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' });

/** "il y a 3 jours", "il y a 2 heures"… */
export function age(date: string): string {
  const hours = (new Date(date).getTime() - Date.now()) / 3_600_000;
  return Math.abs(hours) < 24
    ? relative.format(Math.round(hours), 'hour')
    : relative.format(Math.round(hours / 24), 'day');
}

/** Hours below two days, then days. */
export function duration(hours: number | null): string {
  if (hours === null) return '–';
  const [value, unit] = hours < 48 ? [hours, 'h'] : [hours / 24, 'j'];
  return `${value.toLocaleString('fr', { maximumFractionDigits: 1 })} ${unit}`;
}
