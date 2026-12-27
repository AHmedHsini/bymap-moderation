import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Auth } from '../core/auth';
import { ReportPanel } from './report-panel';

const report = {
  _id: 'r1',
  reason: 'spam',
  comment: '',
  status: 'open',
  createdAt: '2026-12-01T10:00:00Z',
  city: { name: 'Sfax' },
  reporter: { name: 'Sami' },
  openReportsOnPost: 2,
  post: {
    placeName: 'Café',
    content: 'Promo',
    status: 'published',
    createdAt: '2026-11-01T10:00:00Z',
    zone: { name: 'Médina' },
    author: { name: 'Rania', status: 'active' },
  },
};

async function open(isAdmin: boolean) {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: Auth, useValue: { isAdmin: signal(isAdmin) } },
    ],
  });
  const fixture = TestBed.createComponent(ReportPanel);
  fixture.componentRef.setInput('reportId', 'r1');
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);
  http.expectOne('/api/reports/r1').flush(report);
  await fixture.whenStable();
  const page = fixture.nativeElement as HTMLElement;
  const button = (text: string) =>
    [...page.querySelectorAll('button')].find((b) => b.textContent!.includes(text))!;
  return { fixture, http, page, button };
}

describe('ReportPanel', () => {
  it('offers suspension to an admin only', async () => {
    expect((await open(false)).button('Suspendre').disabled).toBe(true);
    TestBed.resetTestingModule();
    expect((await open(true)).button('Suspendre').disabled).toBe(false);
  });

  it('needs an action and a written reason, then sends the decision', async () => {
    const { fixture, http, page, button } = await open(false);
    const decided = vi.fn();
    fixture.componentInstance.decided.subscribe(decided);

    button('Retirer').click();
    await fixture.whenStable();
    expect(button('Confirmer').disabled).toBe(true);

    const box = page.querySelector('textarea')!;
    box.value = 'Arnaque confirmée';
    box.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    button('Confirmer').click();

    const sent = http.expectOne('/api/reports/r1/decision');
    expect(sent.request.body).toEqual({ action: 'remove_post', reason: 'Arnaque confirmée' });
    sent.flush({ closedReports: 2 });
    expect(decided).toHaveBeenCalledWith({ action: 'remove_post', closedReports: 2 });
  });

  it('says the decision was not recorded when someone else was faster', async () => {
    const { fixture, http, page, button } = await open(false);
    button('Classer').click();
    const box = page.querySelector('textarea')!;
    box.value = 'Conforme';
    box.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    button('Confirmer').click();
    http.expectOne('/api/reports/r1/decision').flush({}, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    const decision = {
      action: 'remove_post',
      reason: 'Arnaque',
      decidedAt: '2026-12-02T10:00:00Z',
      staffId: { name: 'Admin' },
    };
    http.expectOne('/api/reports/r1').flush({ ...report, status: 'closed', decision });
    await fixture.whenStable();

    expect(page.querySelector('[role=alert]')!.textContent).toContain('pas été enregistrée');
    expect(page.textContent).toContain('Arnaque');
  });
});
