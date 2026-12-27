import type { Routes } from '@angular/router';
import { adminGuard, signedInGuard } from './core/auth';

export const routes: Routes = [
  {
    path: 'login',
    title: 'Connexion',
    loadComponent: () => import('./pages/login').then((m) => m.Login),
  },
  {
    path: '',
    canActivate: [signedInGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'File de modération',
        loadComponent: () => import('./pages/queue').then((m) => m.Queue),
      },
      {
        path: 'statistiques',
        title: 'Statistiques',
        loadComponent: () => import('./pages/stats').then((m) => m.StatsPage),
      },
      {
        path: 'campagnes',
        title: 'Campagnes',
        canActivate: [adminGuard],
        loadComponent: () => import('./pages/campaigns').then((m) => m.Campaigns),
      },
      {
        path: 'journal',
        title: 'Journal d’audit',
        canActivate: [adminGuard],
        loadComponent: () => import('./pages/audit').then((m) => m.Audit),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
