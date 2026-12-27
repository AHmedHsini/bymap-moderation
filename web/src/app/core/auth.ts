import { HttpClient, type HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { tap, throwError, catchError } from 'rxjs';
import type { Staff } from './models';

interface Session {
  token: string;
  staff: Staff;
}

const KEY = 'bymap-session';

function readSession(): Session | null {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
}

@Injectable({ providedIn: 'root' })
export class Auth {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  // sessionStorage: the session ends when the tab is closed.
  private readonly session = signal(readSession());

  readonly staff = computed(() => this.session()?.staff ?? null);
  readonly token = computed(() => this.session()?.token ?? null);
  // Only decides what to show. The API checks the role on every request.
  readonly isAdmin = computed(() => this.staff()?.role === 'admin');

  login(email: string, password: string) {
    return this.http.post<Session>('/api/auth/login', { email, password }).pipe(
      tap((session) => {
        sessionStorage.setItem(KEY, JSON.stringify(session));
        this.session.set(session);
      }),
    );
  }

  logout(): void {
    sessionStorage.removeItem(KEY);
    this.session.set(null);
    void this.router.navigateByUrl('/login');
  }
}

/** Adds the token, and signs out when the API says it is no longer valid. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(Auth);
  const token = auth.token();
  if (!token) return next(req);
  return next(req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401) auth.logout();
      return throwError(() => error);
    }),
  );
};

export const signedInGuard: CanActivateFn = () =>
  inject(Auth).staff() ? true : inject(Router).parseUrl('/login');

export const adminGuard: CanActivateFn = () =>
  inject(Auth).isAdmin() ? true : inject(Router).parseUrl('/');
