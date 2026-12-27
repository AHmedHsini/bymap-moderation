import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Auth } from './core/auth';
import { ROLES } from './core/labels';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    @if (auth.staff(); as staff) {
      <header>
        <strong>ByMap <span>Modération</span></strong>
        <nav aria-label="Navigation principale">
          <a
            routerLink="/"
            routerLinkActive="on"
            ariaCurrentWhenActive="page"
            [routerLinkActiveOptions]="{ exact: true }"
            >File</a
          >
          <a routerLink="/statistiques" routerLinkActive="on" ariaCurrentWhenActive="page"
            >Statistiques</a
          >
          @if (auth.isAdmin()) {
            <a routerLink="/campagnes" routerLinkActive="on" ariaCurrentWhenActive="page"
              >Campagnes</a
            >
            <a routerLink="/journal" routerLinkActive="on" ariaCurrentWhenActive="page">Journal</a>
          }
        </nav>
        <div class="who">
          <span
            >{{ staff.name }}<small>{{ roles[staff.role] }}</small></span
          >
          <button type="button" (click)="auth.logout()">Se déconnecter</button>
        </div>
      </header>
    }
    <main><router-outlet /></main>
  `,
  styles: `
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem 2rem;
      padding: 0.6rem 1.5rem;
      background: var(--surface);
      border-bottom: 1px solid var(--line);
    }
    strong span {
      font-weight: 400;
      color: var(--muted);
    }
    nav {
      display: flex;
      gap: 0.25rem;
      flex: 1;
    }
    nav a {
      padding: 0.5rem 0.75rem;
      border-radius: 6px;
      color: var(--muted);
      text-decoration: none;
    }
    nav a:hover {
      color: var(--ink);
      background: var(--bg);
    }
    nav a.on {
      color: var(--accent);
      background: var(--accent-soft);
      font-weight: 600;
    }
    .who {
      display: flex;
      align-items: center;
      gap: 1rem;
    }
    small {
      display: block;
      color: var(--muted);
    }
    main {
      max-width: 1240px;
      margin: 0 auto;
      padding: 1.5rem;
    }
    @media (max-width: 640px) {
      header,
      main {
        padding-inline: 1rem;
      }
      .who {
        width: 100%;
        justify-content: space-between;
      }
    }
  `,
})
export class App {
  protected readonly auth = inject(Auth);
  protected readonly roles = ROLES;
}
