import { DatePipe } from '@angular/common';
import { HttpClient, httpResource, type HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DELAYS } from '../core/labels';
import type { Campaign, Named, Page, PlanLine, Zone } from '../core/models';

@Component({
  selector: 'app-campaigns',
  imports: [DatePipe, FormsModule],
  template: `
    <div class="head">
      <div>
        <h1>Campagnes de notifications</h1>
        <p class="muted">
          Simulation : aucun message n’est envoyé. Heures calmes de 22 h à 8 h, 2 notifications au
          plus par personne et par 24 h.
        </p>
      </div>
    </div>

    <div class="split">
      <form class="card" (ngSubmit)="submit()">
        <h2>Nouvelle campagne</h2>
        <label>Titre<input name="title" maxlength="80" [(ngModel)]="title" /></label>
        <label
          >Message<textarea
            name="message"
            rows="3"
            maxlength="200"
            [(ngModel)]="message"
          ></textarea>
        </label>
        <label
          >Ville
          <select name="city" [(ngModel)]="cityId">
            <option value="" disabled>Choisir une ville</option>
            @for (c of cities.value(); track c._id) {
              <option [value]="c._id">{{ c.name }}</option>
            }
          </select>
        </label>
        <label
          >Zone
          <select name="zone" [(ngModel)]="zoneId" [disabled]="!cityId()">
            <option value="">Toute la ville</option>
            @for (z of cityZones(); track z._id) {
              <option [value]="z._id">{{ z.name }}</option>
            }
          </select>
        </label>
        <label
          >Envoi souhaité, heure de Tunis (vide : maintenant)<input
            type="datetime-local"
            name="date"
            [(ngModel)]="date"
        /></label>
        @if (audience.hasValue()) {
          <p aria-live="polite">
            <b>{{ audience.value().audience }}</b>
            {{ audience.value().audience > 1 ? 'personnes ciblées' : 'personne ciblée' }}, hors
            comptes suspendus
          </p>
        }
        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }
        <button class="primary" [disabled]="!ready()">Calculer le plan d’envoi</button>
      </form>

      <div class="results">
        <section class="card" aria-label="Campagnes créées">
          @if (campaigns.error()) {
            <p class="empty">
              Impossible de charger les campagnes.
              <button type="button" (click)="campaigns.reload()">Réessayer</button>
            </p>
          } @else if (list(); as page) {
            <ul>
              @for (c of page.items; track c._id) {
                <li>
                  <button
                    type="button"
                    [class.on]="c._id === activeId()"
                    [attr.aria-pressed]="c._id === activeId()"
                    (click)="chosenId.set(c._id)"
                  >
                    <span
                      ><b>{{ c.title }}</b
                      ><small>{{ c.zone ? c.zone.name + ', ' : '' }}{{ c.city.name }}</small></span
                    >
                    <span class="when"
                      >{{ c.requestedAt | date: 'd MMM, HH:mm'
                      }}<small>{{ c.audience }} pers.</small></span
                    >
                  </button>
                </li>
              } @empty {
                <li class="empty">Aucune campagne. Créez la première avec le formulaire.</li>
              }
            </ul>
            @if (page.total > page.limit) {
              <div class="pager">
                <button type="button" [disabled]="page.page === 1" (click)="go(-1)">
                  Précédent
                </button>
                <small>Page {{ page.page }} sur {{ pages(page) }}</small>
                <button type="button" [disabled]="page.page >= pages(page)" (click)="go(1)">
                  Suivant
                </button>
              </div>
            }
          } @else {
            <p class="empty">Chargement…</p>
          }
        </section>

        @if (active(); as c) {
          <section class="card" aria-label="Plan d’envoi">
            <div class="summary">
              <h2>Plan d’envoi : {{ c.title }}</h2>
              <p>{{ c.message }}</p>
              <dl>
                <div>
                  <dt>À l’heure</dt>
                  <dd>{{ c.audience - c.delayed.quietHours - c.delayed.cap }}</dd>
                </div>
                <div>
                  <dt>Décalés, heures calmes</dt>
                  <dd>{{ c.delayed.quietHours }}</dd>
                </div>
                <div>
                  <dt>Décalés, plafond</dt>
                  <dd>{{ c.delayed.cap }}</dd>
                </div>
              </dl>
            </div>
            @if (plan.error()) {
              <p class="empty">
                Impossible de charger le plan.
                <button type="button" (click)="plan.reload()">Réessayer</button>
              </p>
            } @else if (lines(); as page) {
              <div class="scroll">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Envoi prévu</th>
                      <th scope="col">Personne</th>
                      <th scope="col">Zone</th>
                      <th scope="col">Horaire</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (l of page.items; track l._id) {
                      <tr>
                        <td>{{ l.sendAt | date: 'd MMM, HH:mm' }}</td>
                        <td>{{ l.user.name }}</td>
                        <td>{{ l.zone.name }}</td>
                        <td>{{ delays[l.delay] }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              @if (page.total > page.limit) {
                <div class="pager">
                  <button type="button" [disabled]="page.page === 1" (click)="goPlan(-1)">
                    Précédent
                  </button>
                  <small>Page {{ page.page }} sur {{ pages(page) }}</small>
                  <button type="button" [disabled]="page.page >= pages(page)" (click)="goPlan(1)">
                    Suivant
                  </button>
                </div>
              }
            } @else {
              <p class="empty">Chargement…</p>
            }
          </section>
        }
      </div>
    </div>
  `,
  styles: `
    .split {
      display: grid;
      grid-template-columns: minmax(0, 21rem) minmax(0, 1fr);
      gap: 1.25rem;
      align-items: start;
    }
    form {
      display: grid;
      gap: 0.9rem;
      padding: 1.25rem 1.5rem;
    }
    form .primary {
      justify-self: start;
    }
    .results {
      display: grid;
      gap: 1.25rem;
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    li + li {
      border-top: 1px solid var(--line);
    }
    li button {
      display: flex;
      justify-content: space-between;
      gap: 1rem;
      width: 100%;
      padding: 0.6rem 1rem;
      border: 0;
      border-radius: 0;
      background: none;
      text-align: left;
    }
    li button:hover {
      background: var(--bg);
    }
    li button.on {
      background: var(--accent-soft);
    }
    li button:focus-visible {
      outline-offset: -2px;
    }
    li:first-child button {
      border-radius: 9px 9px 0 0;
    }
    li:last-child button {
      border-radius: 0 0 9px 9px;
    }
    li small {
      display: block;
      color: var(--muted);
    }
    .when {
      text-align: right;
      white-space: nowrap;
    }
    .summary {
      display: grid;
      gap: 0.75rem;
      padding: 1.1rem 1rem;
      border-bottom: 1px solid var(--line);
    }
    dl {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem 2.5rem;
      margin: 0;
    }
    dt {
      font-size: 0.8125rem;
      color: var(--muted);
    }
    dd {
      margin: 0;
      font-size: 1.25rem;
      font-weight: 600;
    }
    @media (max-width: 860px) {
      .split {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class Campaigns {
  private readonly http = inject(HttpClient);
  protected readonly delays = DELAYS;

  protected readonly title = signal('');
  protected readonly message = signal('');
  protected readonly cityId = signal('');
  // Back to "the whole city" when the city changes.
  protected readonly zoneId = linkedSignal({ source: this.cityId, computation: () => '' });
  protected readonly date = signal('');
  protected readonly error = signal('');
  protected readonly busy = signal(false);

  protected readonly cities = httpResource<Named[]>(() => '/api/cities', { defaultValue: [] });
  protected readonly zones = httpResource<Zone[]>(() => '/api/zones', { defaultValue: [] });
  protected readonly cityZones = computed(() =>
    this.zones.value().filter((z) => z.cityId === this.cityId()),
  );
  private readonly target = computed(() => ({
    cityId: this.cityId(),
    ...(this.zoneId() && { zoneId: this.zoneId() }),
  }));
  protected readonly audience = httpResource<{ audience: number }>(() =>
    this.cityId() ? { url: '/api/campaigns/audience', params: this.target() } : undefined,
  );
  protected readonly ready = computed(
    () =>
      this.title().trim().length >= 3 &&
      this.message().trim().length >= 3 &&
      !!this.cityId() &&
      !this.busy(),
  );

  private readonly page = signal(1);
  protected readonly campaigns = httpResource<Page<Campaign>>(
    () => `/api/campaigns?limit=5&page=${this.page()}`,
  );
  protected readonly list = computed(() =>
    this.campaigns.hasValue() ? this.campaigns.value() : null,
  );
  protected readonly chosenId = signal<string | null>(null);
  /** The chosen campaign, or the newest one. */
  protected readonly active = computed(() => {
    const items = this.list()?.items ?? [];
    return items.find((c) => c._id === this.chosenId()) ?? items[0] ?? null;
  });
  protected readonly activeId = computed(() => this.active()?._id ?? null);

  private readonly planPage = linkedSignal({ source: this.activeId, computation: () => 1 });
  protected readonly plan = httpResource<Page<PlanLine>>(() =>
    this.activeId()
      ? `/api/campaigns/${this.activeId()}/plan?limit=10&page=${this.planPage()}`
      : undefined,
  );
  protected readonly lines = computed(() => (this.plan.hasValue() ? this.plan.value() : null));

  protected pages(page: Page<unknown>): number {
    return Math.ceil(page.total / page.limit);
  }

  protected go(step: number): void {
    this.page.update((p) => p + step);
  }

  protected goPlan(step: number): void {
    this.planPage.update((p) => p + step);
  }

  protected submit(): void {
    if (!this.ready()) return;
    this.busy.set(true);
    this.error.set('');
    const body = {
      title: this.title(),
      message: this.message(),
      ...this.target(),
      // The field has no time zone: read it as Tunis time (UTC+1 all year).
      ...(this.date() && { requestedAt: `${this.date()}:00+01:00` }),
    };
    this.http.post<{ _id: string }>('/api/campaigns', body).subscribe({
      next: ({ _id }) => {
        this.busy.set(false);
        this.title.set('');
        this.message.set('');
        this.date.set('');
        this.chosenId.set(_id);
        this.page.set(1);
        this.campaigns.reload();
      },
      error: (e: HttpErrorResponse) => {
        this.busy.set(false);
        const badDate = e.error?.details?.some((d: { field: string }) => d.field === 'requestedAt');
        this.error.set(
          badDate
            ? 'Choisissez une date à venir, dans les 90 prochains jours.'
            : e.status === 400
              ? 'Campagne refusée : vérifiez la cible, elle doit contenir au moins une personne.'
              : 'La campagne n’a pas été créée. Réessayez.',
        );
      },
    });
  }
}
