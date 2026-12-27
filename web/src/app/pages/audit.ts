import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, signal } from '@angular/core';
import { ACTIONS, AUTHOR_STATUSES, POST_STATUSES, ROLES } from '../core/labels';
import type { AuditEntry, Page } from '../core/models';

@Component({
  selector: 'app-audit',
  imports: [DatePipe],
  template: `
    <div class="head">
      <div>
        <h1>Journal d’audit</h1>
        <p class="muted">Lecture seule, de la décision la plus récente à la plus ancienne</p>
      </div>
    </div>
    <div class="card">
      @if (logs.error()) {
        <p class="empty">
          Impossible de charger le journal.
          <button type="button" (click)="logs.reload()">Réessayer</button>
        </p>
      } @else if (list(); as page) {
        <div class="scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Quand</th>
                <th scope="col">Qui</th>
                <th scope="col">Action</th>
                <th scope="col">Sur</th>
                <th scope="col">Avant → après</th>
              </tr>
            </thead>
            <tbody>
              @for (e of page.items; track e._id) {
                <tr>
                  <td class="when">
                    {{ e.at | date: 'd MMM y' }}<small>{{ e.at | date: 'HH:mm' }}</small>
                  </td>
                  <td>
                    {{ e.actor.name }}<small>{{ roles[e.actor.role] }}</small>
                  </td>
                  <td>
                    {{ actions[e.action] }}<small>{{ e.reason }}</small>
                  </td>
                  <td>
                    {{ e.post.placeName }}<small>{{ e.author.name }}</small>
                  </td>
                  <td>
                    @for (c of changes(e); track c) {
                      <div>{{ c }}</div>
                    }
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="5" class="empty">Aucune décision pour l’instant.</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        @if (page.total) {
          <div class="pager">
            <button type="button" [disabled]="page.page === 1" (click)="move(-1)">Précédent</button>
            <small>Page {{ page.page }} sur {{ pages() }}</small>
            <button type="button" [disabled]="page.page >= pages()" (click)="move(1)">
              Suivant
            </button>
          </div>
        }
      } @else {
        <p class="empty">Chargement…</p>
      }
    </div>
  `,
  styles: `
    td small {
      display: block;
      color: var(--muted);
    }
    .when {
      white-space: nowrap;
    }
  `,
})
export class Audit {
  protected readonly actions = ACTIONS;
  protected readonly roles = ROLES;
  private readonly page = signal(1);
  protected readonly logs = httpResource<Page<AuditEntry>>(
    () => `/api/audit-logs?limit=10&page=${this.page()}`,
  );
  protected readonly list = computed(() => (this.logs.hasValue() ? this.logs.value() : null));
  protected readonly pages = computed(() => {
    const list = this.list();
    return list ? Math.ceil(list.total / list.limit) : 0;
  });

  protected move(step: number): void {
    this.page.update((p) => p + step);
  }

  /** Lists only what the decision changed. */
  protected changes({ before, after }: AuditEntry): string[] {
    const lines = [`Signalements ouverts : ${before.openReports} → ${after.openReports}`];
    if (before.postStatus !== after.postStatus) {
      lines.unshift(
        `Publication : ${POST_STATUSES[before.postStatus]} → ${POST_STATUSES[after.postStatus]}`,
      );
    }
    if (before.authorStatus !== after.authorStatus) {
      lines.unshift(
        `Auteur : ${AUTHOR_STATUSES[before.authorStatus]} → ${AUTHOR_STATUSES[after.authorStatus]}`,
      );
    }
    return lines;
  }
}
