import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { duration } from '../core/labels';
import type { Named, Stats } from '../core/models';

@Component({
  selector: 'app-stats',
  imports: [DatePipe, FormsModule],
  template: `
    <div class="head">
      <div>
        <h1>Statistiques</h1>
        <p class="muted">Jours calendaires, heure de Tunis</p>
      </div>
      <div class="filters">
        <label
          >Période
          <select [(ngModel)]="days">
            <option [ngValue]="7">7 jours</option>
            <option [ngValue]="14">14 jours</option>
            <option [ngValue]="30">30 jours</option>
          </select>
        </label>
        <label
          >Ville
          <select [(ngModel)]="cityId">
            <option value="">Toutes</option>
            @for (c of cities.value(); track c._id) {
              <option [value]="c._id">{{ c.name }}</option>
            }
          </select>
        </label>
      </div>
    </div>

    @if (stats.error()) {
      <p class="card empty">
        Impossible de charger les statistiques.
        <button type="button" (click)="stats.reload()">Réessayer</button>
      </p>
    } @else if (data(); as s) {
      <dl class="card tiles">
        <div>
          <dt>Signalements reçus</dt>
          <dd>{{ s.total.received }}</dd>
        </div>
        <div>
          <dt>Signalements traités</dt>
          <dd>{{ s.total.handled }}</dd>
        </div>
        <div>
          <dt>Délai moyen de traitement</dt>
          <dd>{{ duration(s.total.averageHandlingHours) }}</dd>
        </div>
      </dl>

      <section class="card chart">
        <div class="title">
          <h2>Par jour</h2>
          <p class="legend">
            <span><i class="received"></i>Reçus</span><span><i class="handled"></i>Traités</span>
          </p>
        </div>
        <div class="scroll">
          <div class="plot" [style.min-width.px]="s.byDay.length * 20 + 28">
            @for (t of ticks(); track t) {
              <div class="grid" [style.bottom.%]="(t / max()) * 100">
                <small>{{ t }}</small>
              </div>
            }
            <div class="days">
              @for (d of s.byDay; track d.day; let i = $index) {
                <div class="day" [class.end]="i > s.byDay.length / 2">
                  <i class="received" [style.height.%]="(d.received / max()) * 100"></i>
                  <i class="handled" [style.height.%]="(d.handled / max()) * 100"></i>
                  @if ((s.byDay.length - 1 - i) % step() === 0) {
                    <small>{{ d.day | date: 'd/MM' }}</small>
                  }
                  <div class="tip">
                    <b>{{ d.day | date: 'EEEE d MMMM' }}</b><br />{{ d.received }} reçus,
                    {{ d.handled }} traités
                  </div>
                </div>
              }
            </div>
          </div>
        </div>
        <details>
          <summary>Voir les chiffres</summary>
          <div class="scroll">
            <table>
              <thead>
                <tr>
                  <th scope="col">Jour</th>
                  <th scope="col" class="num">Reçus</th>
                  <th scope="col" class="num">Traités</th>
                </tr>
              </thead>
              <tbody>
                @for (d of s.byDay; track d.day) {
                  <tr>
                    <td>{{ d.day | date: 'EEE d MMMM' }}</td>
                    <td class="num">{{ d.received }}</td>
                    <td class="num">{{ d.handled }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <section class="card scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Ville</th>
              <th scope="col" class="num">Reçus</th>
              <th scope="col" class="num">Traités</th>
              <th scope="col" class="num">Délai moyen</th>
            </tr>
          </thead>
          <tbody>
            @for (c of s.byCity; track c.city._id) {
              <tr>
                <td>{{ c.city.name }}</td>
                <td class="num">{{ c.received }}</td>
                <td class="num">{{ c.handled }}</td>
                <td class="num">{{ duration(c.averageHandlingHours) }}</td>
              </tr>
            }
          </tbody>
        </table>
      </section>
    } @else {
      <p class="card empty">Chargement…</p>
    }
  `,
  styles: `
    .tiles {
      display: flex;
      flex-wrap: wrap;
      gap: 1rem 3.5rem;
      margin: 0 0 1.25rem;
      padding: 1.1rem 1.5rem;
    }
    dt {
      color: var(--muted);
    }
    dd {
      margin: 0;
      font-size: 1.75rem;
      line-height: 1.25;
      font-weight: 600;
    }
    .chart {
      margin-bottom: 1.25rem;
      padding: 1.1rem 1.5rem;
    }
    .title {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 0.5rem;
    }
    .legend {
      display: flex;
      gap: 1.25rem;
    }
    .legend i {
      display: inline-block;
      width: 10px;
      height: 10px;
      margin-right: 0.4rem;
      border-radius: 2px;
    }
    .received {
      background: var(--received);
    }
    .handled {
      background: var(--handled);
    }
    .plot {
      position: relative;
      height: 200px;
      margin: 3.5rem 0 1.75rem;
    }
    .grid {
      position: absolute;
      left: 0;
      right: 0;
      border-top: 1px solid var(--line);
    }
    .grid small {
      position: absolute;
      top: -0.65em;
      left: 0;
      padding-right: 0.4rem;
      background: var(--surface);
      color: var(--muted);
      line-height: 1.3;
    }
    .days {
      position: absolute;
      inset: 0 0 0 28px;
      display: flex;
    }
    .day {
      position: relative;
      flex: 1;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      gap: 2px;
      border-radius: 4px 4px 0 0;
    }
    .day:hover {
      background: rgb(23 35 31 / 0.06);
    }
    .day > i {
      flex: 0 1 12px;
      border-radius: 3px 3px 0 0;
    }
    .day > small {
      position: absolute;
      top: calc(100% + 0.3rem);
      color: var(--muted);
      white-space: nowrap;
    }
    .tip {
      position: absolute;
      bottom: calc(100% + 6px);
      left: 0;
      z-index: 1;
      padding: 0.4rem 0.7rem;
      border-radius: 6px;
      background: var(--ink);
      color: #fff;
      font-size: 0.8125rem;
      white-space: nowrap;
      pointer-events: none;
      visibility: hidden;
    }
    .day.end .tip {
      left: auto;
      right: 0;
    }
    .day:hover .tip {
      visibility: visible;
    }
    summary {
      color: var(--accent);
      cursor: pointer;
    }
  `,
})
export class StatsPage {
  protected readonly duration = duration;
  protected readonly days = signal(30);
  protected readonly cityId = signal('');
  protected readonly cities = httpResource<Named[]>(() => '/api/cities', { defaultValue: [] });
  protected readonly stats = httpResource<Stats>(() => ({
    url: '/api/stats',
    params: { days: this.days(), ...(this.cityId() && { cityId: this.cityId() }) },
  }));
  protected readonly data = computed(() => (this.stats.hasValue() ? this.stats.value() : null));

  /** Whole-number gridlines: at most five steps up to the highest day. */
  protected readonly ticks = computed(() => {
    const highest = Math.max(
      1,
      ...(this.data()?.byDay ?? []).flatMap((d) => [d.received, d.handled]),
    );
    const step = Math.ceil(highest / 5);
    return Array.from({ length: Math.ceil(highest / step) + 1 }, (_, i) => i * step);
  });
  protected readonly max = computed(() => this.ticks().at(-1)!);
  /** One date label in five on a long period. */
  protected readonly step = computed(() => (this.days() > 14 ? 5 : 2));
}
