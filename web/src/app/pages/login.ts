import type { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Auth } from '../core/auth';

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  template: `
    <form class="card" (ngSubmit)="submit()">
      <h1>Console de modération</h1>
      <label
        >E-mail<input
          type="email"
          name="email"
          autocomplete="username"
          required
          [(ngModel)]="email"
      /></label>
      <label
        >Mot de passe<input
          type="password"
          name="password"
          autocomplete="current-password"
          required
          [(ngModel)]="password"
      /></label>
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
      <button class="primary" [disabled]="busy() || !email() || !password()">Se connecter</button>
    </form>
  `,
  styles: `
    form {
      display: grid;
      gap: 1rem;
      max-width: 24rem;
      margin: 12vh auto 0;
      padding: 1.75rem;
    }
  `,
})
export class Login {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly error = signal('');
  protected readonly busy = signal(false);

  protected submit(): void {
    this.busy.set(true);
    this.error.set('');
    this.auth.login(this.email(), this.password()).subscribe({
      next: () => void this.router.navigateByUrl('/'),
      error: (e: HttpErrorResponse) => {
        this.busy.set(false);
        this.error.set(
          e.status === 401 || e.status === 400
            ? 'E-mail ou mot de passe incorrect.'
            : e.status === 429
              ? 'Trop de tentatives. Réessayez dans 15 minutes.'
              : 'Le serveur ne répond pas. Vérifiez que l’API est lancée.',
        );
      },
    });
  }
}
