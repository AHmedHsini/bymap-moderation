import { DatePipe } from '@angular/common';
import { HttpClient, httpResource, type HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Auth } from '../core/auth';
import { ACTIONS, AUTHOR_STATUSES, POST_STATUSES, REASONS } from '../core/labels';
import type { Action, ReportDetail } from '../core/models';

@Component({
  selector: 'app-report-panel',
  imports: [DatePipe, FormsModule],
  template: `
    <section class="card" aria-label="Signalement sélectionné">
      @if (detail.error()) {
        <p class="empty">
          Impossible de charger ce signalement.
          <button type="button" (click)="detail.reload()">Réessayer</button>
        </p>
      } @else if (report(); as r) {
        <div class="body">
          <p class="muted">
            {{ reasons[r.reason] }}, signalé par {{ r.reporter.name }} le
            {{ r.createdAt | date: 'd MMMM à HH:mm' }}
          </p>
          <blockquote>{{ r.post.content }}</blockquote>
          @if (r.comment) {
            <p>« {{ r.comment }} »</p>
          }
          <dl>
            <div>
              <dt>Lieu</dt>
              <dd>
                {{ r.post.placeName }}<small>{{ r.post.zone.name }}, {{ r.city.name }}</small>
              </dd>
            </div>
            <div>
              <dt>Auteur</dt>
              <dd>
                {{ r.post.author.name
                }}<small>Compte {{ authorStatuses[r.post.author.status] }}</small>
              </dd>
            </div>
            <div>
              <dt>Publication</dt>
              <dd>
                {{ r.post.createdAt | date: 'd MMM y'
                }}<small>{{ postStatuses[r.post.status] }}</small>
              </dd>
            </div>
          </dl>
        </div>

        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }
        @if (r.decision; as d) {
          <div class="decide">
            <h2>{{ actions[d.action] }}</h2>
            <p>{{ d.reason }}</p>
            <p class="muted">{{ d.staffId.name }}, le {{ d.decidedAt | date: 'd MMMM à HH:mm' }}</p>
          </div>
        } @else {
          <form class="decide" (ngSubmit)="submit()">
            <h2>Décision</h2>
            @if (r.openReportsOnPost > 1) {
              <p class="muted">
                Elle clôturera les {{ r.openReportsOnPost }} signalements ouverts de cette
                publication.
              </p>
            }
            <div class="actions" role="group" aria-label="Choisir une décision">
              @for (a of actionList; track a) {
                <button
                  type="button"
                  [class.on]="action() === a"
                  [class.danger]="a === 'suspend_author'"
                  [attr.aria-pressed]="action() === a"
                  [disabled]="blocked(a)"
                  (click)="action.set(a); reasonBox.focus()"
                >
                  {{ actions[a] }}
                </button>
              }
            </div>
            @if (hint()) {
              <p class="muted">{{ hint() }}</p>
            }
            <label
              >Motif de la décision (obligatoire)
              <textarea
                #reasonBox
                name="reason"
                rows="2"
                maxlength="500"
                [(ngModel)]="reason"
              ></textarea>
            </label>
            <button class="primary" [disabled]="!ready()">
              {{ action() ? 'Confirmer : ' + actions[action()!].toLowerCase() : 'Confirmer' }}
            </button>
          </form>
        }
      } @else {
        <p class="empty">Chargement…</p>
      }
    </section>
  `,
  styles: `
    .body,
    .decide {
      display: grid;
      gap: 1rem;
      padding: 1.25rem 1.5rem;
    }
    .decide {
      border-top: 1px solid var(--line);
      gap: 0.85rem;
    }
    blockquote {
      margin: 0;
      font-size: 1.1875rem;
      line-height: 1.45;
      text-wrap: pretty;
    }
    dl {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem 2.5rem;
      margin: 0;
    }
    dt {
      font-size: 0.8125rem;
      color: var(--muted);
    }
    dd {
      margin: 0;
    }
    dd small {
      display: block;
      color: var(--muted);
    }
    .error {
      margin: 0 1.5rem 1.25rem;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .actions .on {
      border-color: var(--accent);
      background: var(--accent-soft);
      color: var(--accent);
      font-weight: 600;
    }
    .actions .danger {
      color: var(--danger);
    }
    .actions .danger.on {
      border-color: var(--danger);
      background: var(--danger-soft);
      color: var(--danger);
    }
    .primary {
      justify-self: start;
    }
  `,
})
export class ReportPanel {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(Auth);

  readonly reportId = input.required<string>();
  readonly decided = output<{ action: Action; closedReports: number }>();
  /** Someone else handled this report: the list is out of date. */
  readonly stale = output<void>();

  protected readonly actions = ACTIONS;
  protected readonly actionList = Object.keys(ACTIONS) as Action[];
  protected readonly reasons = REASONS;
  protected readonly authorStatuses = AUTHOR_STATUSES;
  protected readonly postStatuses = POST_STATUSES;

  protected readonly detail = httpResource<ReportDetail>(() => `/api/reports/${this.reportId()}`);
  protected readonly report = computed(() => (this.detail.hasValue() ? this.detail.value() : null));

  // The form empties itself when another report is opened.
  protected readonly action = linkedSignal<string, Action | null>({
    source: this.reportId,
    computation: () => null,
  });
  protected readonly reason = linkedSignal({ source: this.reportId, computation: () => '' });
  protected readonly error = linkedSignal({ source: this.reportId, computation: () => '' });
  protected readonly busy = signal(false);
  protected readonly ready = computed(
    () => !!this.action() && this.reason().trim().length >= 3 && !this.busy(),
  );

  private readonly suspended = computed(() => this.report()?.post.author.status === 'suspended');
  protected readonly hint = computed(() =>
    this.suspended()
      ? 'Cet auteur est déjà suspendu.'
      : this.auth.isAdmin()
        ? ''
        : 'Seul un administrateur peut suspendre un compte.',
  );

  protected blocked(action: Action): boolean {
    if (action === 'suspend_author') return this.suspended() || !this.auth.isAdmin();
    return action === 'warn_author' && this.suspended();
  }

  protected submit(): void {
    const action = this.action();
    if (!action || !this.ready()) return;
    this.busy.set(true);
    this.error.set('');
    this.http
      .post<{ closedReports: number }>(`/api/reports/${this.reportId()}/decision`, {
        action,
        reason: this.reason(),
      })
      .subscribe({
        next: ({ closedReports }) => {
          this.busy.set(false);
          this.decided.emit({ action, closedReports });
        },
        error: (e: HttpErrorResponse) => {
          this.busy.set(false);
          if (e.status === 409) {
            this.error.set(
              'Votre décision n’a pas été enregistrée : la situation a changé entre-temps. Voici l’état actuel.',
            );
            this.detail.reload();
            this.stale.emit();
          } else {
            this.error.set('La décision n’a pas été enregistrée. Réessayez.');
          }
        },
      });
  }
}
