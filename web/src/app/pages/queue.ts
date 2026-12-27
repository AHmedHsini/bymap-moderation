import { httpResource } from '@angular/common/http';
import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ACTIONS, age, REASONS, STATUSES } from '../core/labels';
import type { Named, Page, ReportSummary } from '../core/models';
import { ReportPanel } from './report-panel';

@Component({
  selector: 'app-queue',
  imports: [FormsModule, ReportPanel],
  template: `
    <div class="head">
      <div>
        <h1>File de modération</h1>
        <p class="muted" aria-live="polite">{{ notice() || 'Du plus ancien au plus récent' }}</p>
      </div>
      <div class="filters">
        <label
          >Statut
          <select [ngModel]="status()" (ngModelChange)="filter(status, $event)">
            <option value="">Tous</option>
            @for (o of statuses; track o[0]) {
              <option [value]="o[0]">{{ o[1] }}</option>
            }
          </select>
        </label>
        <label
          >Motif
          <select [ngModel]="reason()" (ngModelChange)="filter(reason, $event)">
            <option value="">Tous</option>
            @for (o of reasons; track o[0]) {
              <option [value]="o[0]">{{ o[1] }}</option>
            }
          </select>
        </label>
        <label
          >Ville
          <select [ngModel]="cityId()" (ngModelChange)="filter(cityId, $event)">
            <option value="">Toutes</option>
            @for (c of cities.value(); track c._id) {
              <option [value]="c._id">{{ c.name }}</option>
            }
          </select>
        </label>
      </div>
    </div>

    <div class="split">
      <section class="card" aria-label="Signalements">
        @if (reports.error()) {
          <p class="empty">
            Impossible de charger la file.
            <button type="button" (click)="reports.reload()">Réessayer</button>
          </p>
        } @else if (list(); as page) {
          <ul>
            @for (r of page.items; track r._id) {
              <li>
                <button
                  type="button"
                  [class.on]="r._id === activeId()"
                  [attr.aria-pressed]="r._id === activeId()"
                  (click)="open(r._id, panel)"
                >
                  <span class="top"
                    ><b>{{ reasonLabels[r.reason] }}</b
                    ><small>{{ age(r.createdAt) }}</small></span
                  >
                  <span class="text">{{ r.post.content }}</span>
                  <small
                    >{{ r.post.placeName }}, {{ r.city.name }}
                    @if (r.status === 'closed') {
                      · Clos
                    }
                  </small>
                </button>
              </li>
            } @empty {
              <li class="empty">Aucun signalement ne correspond à ces filtres.</li>
            }
          </ul>
          @if (page.total) {
            <div class="pager">
              <button type="button" [disabled]="page.page === 1" (click)="go(-1)">Précédent</button>
              <small
                >{{ (page.page - 1) * page.limit + 1 }} à
                {{ (page.page - 1) * page.limit + page.items.length }} sur {{ page.total }}</small
              >
              <button
                type="button"
                [disabled]="page.page * page.limit >= page.total"
                (click)="go(1)"
              >
                Suivant
              </button>
            </div>
          }
        } @else {
          <p class="empty">Chargement…</p>
        }
      </section>

      <div #panel class="panel">
        @if (activeId(); as id) {
          <app-report-panel [reportId]="id" (decided)="onDecided($event)" (stale)="onStale(id)" />
        }
      </div>
    </div>
  `,
  styles: `
    .split {
      display: grid;
      grid-template-columns: minmax(0, 24rem) minmax(0, 1fr);
      gap: 1.25rem;
      align-items: start;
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
      display: grid;
      gap: 0.1rem;
      width: 100%;
      padding: 0.75rem 1rem;
      border: 0;
      border-radius: 0;
      background: none;
      text-align: left;
    }
    li:first-child button {
      border-radius: 9px 9px 0 0;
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
    .top {
      display: flex;
      justify-content: space-between;
      gap: 1rem;
    }
    .text {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    li small {
      color: var(--muted);
    }
    .panel {
      position: sticky;
      top: 1.25rem;
      scroll-margin-top: 1rem;
    }
    @media (max-width: 860px) {
      .split {
        grid-template-columns: minmax(0, 1fr);
      }
      .panel {
        position: static;
      }
    }
  `,
})
export class Queue {
  protected readonly age = age;
  protected readonly reasonLabels = REASONS;
  protected readonly reasons = Object.entries(REASONS);
  protected readonly statuses = Object.entries(STATUSES);

  protected readonly status = signal('open');
  protected readonly reason = signal('');
  protected readonly cityId = signal('');
  protected readonly page = signal(1);
  protected readonly notice = signal('');
  private readonly chosenId = signal<string | null>(null);

  protected readonly cities = httpResource<Named[]>(() => '/api/cities', { defaultValue: [] });
  protected readonly reports = httpResource<Page<ReportSummary>>(() => ({
    url: '/api/reports',
    params: {
      page: this.page(),
      limit: 8,
      ...(this.status() && { status: this.status() }),
      ...(this.reason() && { reason: this.reason() }),
      ...(this.cityId() && { cityId: this.cityId() }),
    },
  }));
  protected readonly list = computed(() => (this.reports.hasValue() ? this.reports.value() : null));
  /** The report the moderator opened, or the oldest one: it saves a click. */
  protected readonly activeId = computed(
    () => this.chosenId() ?? this.list()?.items[0]?._id ?? null,
  );

  protected filter(target: { set(value: string): void }, value: string): void {
    target.set(value);
    this.page.set(1);
    this.chosenId.set(null);
  }

  protected go(step: number): void {
    this.page.update((p) => p + step);
    this.chosenId.set(null);
  }

  protected open(id: string, panel: HTMLElement): void {
    this.chosenId.set(id);
    // On a narrow screen the panel is below the list.
    if (matchMedia('(max-width: 860px)').matches) panel.scrollIntoView();
  }

  protected onStale(id: string): void {
    // Keep this report open, so the moderator sees what happened to it.
    this.chosenId.set(id);
    this.reports.reload();
  }

  protected onDecided({
    action,
    closedReports,
  }: {
    action: keyof typeof ACTIONS;
    closedReports: number;
  }): void {
    const n = closedReports;
    this.notice.set(`${ACTIONS[action]} : ${n} signalement${n > 1 ? 's' : ''} clos.`);

    // Move on to the next report, skipping those the decision just closed.
    const items = this.list()?.items ?? [];
    const index = items.findIndex((r) => r._id === this.activeId());
    const postId = items[index]?.post._id;
    const others = [...items.slice(index + 1), ...items.slice(0, Math.max(index, 0))];
    const next = others.find((r) => r.post._id !== postId && r.status === 'open');
    this.chosenId.set(next?._id ?? null);
    if (!next && this.page() > 1) this.page.update((p) => p - 1);
    else this.reports.reload();
  }
}
