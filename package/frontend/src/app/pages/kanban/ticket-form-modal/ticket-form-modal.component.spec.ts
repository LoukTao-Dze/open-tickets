import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { KanbanTicketOptions, LanePriority } from '../../../interface/kanban.interface';
import { KanbanApiService } from '../../../services/kanban-api.service';
import {
  TicketFormModalAction,
  TicketFormModalComponent,
  TicketFormModalData,
} from './ticket-form-modal.component';

const REQUIRED_FIELDS = [
  ['columnId', 'Lane'],
  ['title', 'Title'],
  ['priority', 'Priority'],
  ['projectId', 'Project'],
  ['assigneeAlt', 'Assignee'],
  ['meta', 'Meta'],
  ['taskType', 'Task Type'],
  ['jobType', 'Job Type'],
] as const;
const LENGTH_LIMITS = [
  ['title', 'Title', 300],
  ['detail', 'Detail', 2000],
  ['assigneeAlt', 'Assignee', 80],
] as const;
const OPTIONS: KanbanTicketOptions = {
  priorities: ['Low', 'High'],
  taskTypes: ['Feature', 'Bug'],
  jobTypes: ['Frontend', 'Backend'],
  meta: [
    { icon: 'schedule', label: 'New' },
    { icon: 'sync', label: 'In Review' },
  ],
};

describe('TicketFormModalComponent validation', () => {
  let fixture: ComponentFixture<TicketFormModalComponent>;
  let view: HTMLElement;
  const close = vi.fn();
  const dialogData: TicketFormModalData = {
    projects: [{ id: 'project-1', project_name: 'Project' }],
    columns: [
      {
        id: 'custom-lane',
        name: 'Review',
        color: '#123abc',
        priority: LanePriority.TODO,
        status: 'active',
        count: 0,
        tickets: [],
      },
    ],
    action: TicketFormModalAction.ADD,
  };

  beforeEach(async () => {
    close.mockClear();
    await TestBed.configureTestingModule({
      imports: [TicketFormModalComponent],
      providers: [
        { provide: MatDialogRef, useValue: { close } },
        { provide: MAT_DIALOG_DATA, useValue: dialogData },
        { provide: KanbanApiService, useValue: { getTicketOptions: () => of(OPTIONS) } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(TicketFormModalComponent);
    view = fixture.nativeElement;
    fixture.detectChanges();
  });

  it('does not show errors before interaction', () => {
    expect(view.querySelector('[aria-invalid="true"]')).toBeNull();
    expect(view.querySelector('#title-error')?.textContent?.trim()).toBe('');
    expect(view.querySelector('#assigneeAlt-error')?.textContent?.trim()).toBe('');
  });

  it('uses the first available lane when the original todo lane no longer exists', () => {
    expect(fixture.componentInstance.form.get('columnId')?.value).toBe('custom-lane');
    expect(view.querySelector('select[formControlName="columnId"] option')?.textContent).toContain(
      'Review',
    );
  });

  it.each(REQUIRED_FIELDS)('shows a required error for %s after blur', (field, label) => {
    fixture.componentInstance.form.get(field)!.setValue(null);
    fixture.detectChanges();
    const input = view.querySelector<HTMLElement>(`[formControlName="${field}"]`)!;
    expect(input.getAttribute('aria-invalid')).toBe('false');

    input.dispatchEvent(new Event('blur'));
    fixture.detectChanges();

    expect(input.matches('.ng-invalid.ng-touched')).toBe(true);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe(`${field}-error`);
    expect(view.querySelector(`#${field}-error`)?.textContent).toContain(`${label} is required.`);
  });

  it.each(LENGTH_LIMITS)(
    'shows the length limit for %s and clears it at the boundary',
    (field, label, limit) => {
      const control = fixture.componentInstance.form.get(field)!;
      control.setValue('x'.repeat(limit + 1));
      control.markAsTouched();
      fixture.detectChanges();

      expect(view.querySelector(`#${field}-error`)?.textContent).toContain(
        `${label} must be ${limit} characters or fewer.`,
      );
      expect(view.querySelector(`[formControlName="${field}"]`)?.getAttribute('aria-invalid')).toBe(
        'true',
      );

      control.setValue('x'.repeat(limit));
      fixture.detectChanges();

      expect(view.querySelector(`#${field}-error`)?.textContent?.trim()).toBe('');
      expect(view.querySelector(`[formControlName="${field}"]`)?.matches('.ng-invalid')).toBe(
        false,
      );
      expect(view.querySelector(`[formControlName="${field}"]`)?.getAttribute('aria-invalid')).toBe(
        'false',
      );
    },
  );

  it('shows errors on submit and only closes after corrections', () => {
    const form = view.querySelector('form')!;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(close).not.toHaveBeenCalled();
    expect(view.querySelector('#title-error')?.textContent).toContain('Title is required.');
    expect(view.querySelector('#assigneeAlt-error')?.textContent).toContain(
      'Assignee is required.',
    );

    fixture.componentInstance.form.patchValue({ title: 'Ticket', assigneeAlt: 'Assignee' });
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(close).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Ticket',
        assigneeAlt: 'Assignee',
        meta: [OPTIONS.meta[0]],
        createDate: expect.any(String),
        updateDate: expect.any(String),
      }),
    );
    expect(view.querySelector('[aria-invalid="true"]')).toBeNull();
  });

  it('shows the project error when no projects are available', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [TicketFormModalComponent],
      providers: [
        { provide: MatDialogRef, useValue: { close } },
        { provide: KanbanApiService, useValue: { getTicketOptions: () => of(OPTIONS) } },
        {
          provide: MAT_DIALOG_DATA,
          useValue: { projects: [], action: TicketFormModalAction.ADD },
        },
      ],
    });
    const emptyFixture = TestBed.createComponent(TicketFormModalComponent);
    emptyFixture.detectChanges();
    emptyFixture.componentInstance.onSubmit();
    emptyFixture.detectChanges();
    const emptyView: HTMLElement = emptyFixture.nativeElement;

    expect(emptyView.querySelector('#projectId-error')?.textContent).toContain(
      'Project is required.',
    );
    expect(close).not.toHaveBeenCalled();
  });
});

describe('TicketFormModalComponent linked scenes', () => {
  function render(linkedSuites$: TicketFormModalData['linkedSuites$']): HTMLElement {
    TestBed.configureTestingModule({
      imports: [TicketFormModalComponent],
      providers: [
        provideRouter([]),
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
        { provide: KanbanApiService, useValue: { getTicketOptions: () => of(OPTIONS) } },
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            projects: [{ id: 'project-1', project_name: 'Project' }],
            columns: [],
            action: TicketFormModalAction.EDIT,
            ticket: { id: 'T-1', project: { id: 'project-1' } },
            linkedSuites$,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(TicketFormModalComponent);
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  it('links each referencing scene suite back to the scenes page', () => {
    const chips = render(
      of([
        { id: 'suite-1', name: 'Login suite' },
        { id: 'suite-2', name: 'Checkout suite' },
      ]),
    ).querySelectorAll<HTMLAnchorElement>('a.suite-chip');
    expect(chips[0].textContent).toContain('Login suite');
    expect(chips[1].textContent).toContain('Checkout suite');
    expect(chips[0].getAttribute('href')).toBe('/scenes?project=project-1&suite=suite-1');
  });

  it('says so when no scene references the ticket and hides the field when unavailable', () => {
    expect(render(of([])).querySelector('.suite-empty')).not.toBeNull();
    TestBed.resetTestingModule();
    expect(render(of(null)).textContent).not.toContain('Referenced in scenes');
  });
});

describe('TicketFormModalComponent ticket options', () => {
  const close = vi.fn();

  function render(
    getTicketOptions: () => ReturnType<KanbanApiService['getTicketOptions']>,
    ticket?: object,
  ) {
    TestBed.configureTestingModule({
      imports: [TicketFormModalComponent],
      providers: [
        { provide: MatDialogRef, useValue: { close } },
        { provide: KanbanApiService, useValue: { getTicketOptions } },
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            projects: [],
            columns: [],
            action: ticket ? TicketFormModalAction.EDIT : TicketFormModalAction.ADD,
            ticket,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(TicketFormModalComponent);
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => close.mockClear());

  it('waits for database options before selecting defaults and allowing submission', () => {
    const options = new Subject<KanbanTicketOptions>();
    const fixture = render(() => options.asObservable());
    expect(fixture.nativeElement.querySelector('button[type="submit"]').disabled).toBe(true);
    fixture.componentInstance.onSubmit();
    expect(close).not.toHaveBeenCalled();
    options.next(OPTIONS);
    fixture.detectChanges();
    expect(fixture.componentInstance.form.value).toMatchObject({
      priority: 'Low',
      taskType: 'Feature',
      jobType: 'Frontend',
      meta: OPTIONS.meta[0],
    });
    expect(
      fixture.nativeElement.querySelectorAll('select[formControlName="jobType"] option').length,
    ).toBe(2);
    expect(fixture.nativeElement.querySelector('button[type="submit"]').disabled).toBe(false);
  });

  it('retains existing values that are no longer in the option list', () => {
    const ticket = {
      priority: 'Urgent',
      taskType: 'Legacy task',
      jobType: 'Legacy job',
      meta: [{ icon: 'legacy', label: 'Legacy meta' }],
      project: { id: 'project-1' },
    };
    const fixture = render(() => of(OPTIONS), ticket);
    expect(fixture.componentInstance.form.value).toMatchObject({
      priority: ticket.priority,
      taskType: ticket.taskType,
      jobType: ticket.jobType,
      meta: ticket.meta[0],
    });

    expect(fixture.componentInstance.priorities).toContain('Urgent');
    expect(fixture.componentInstance.taskTypes).toContain('Legacy task');
    expect(fixture.componentInstance.jobTypes).toContain('Legacy job');
    expect(fixture.componentInstance.ticketMetaItems).toContainEqual(ticket.meta[0]);
  });

  it('distinguishes meta options sharing an icon and preserves an old label', () => {
    const ticket = {
      priority: 'Low',
      taskType: 'Feature',
      jobType: 'Frontend',
      meta: [{ icon: 'schedule', label: 'Old label' }],
      project: { id: 'project-1' },
    };
    const fixture = render(() => of(OPTIONS), ticket);
    expect(fixture.componentInstance.ticketMetaItems).toContainEqual(ticket.meta[0]);
    expect(fixture.componentInstance.compareMeta(OPTIONS.meta[0], ticket.meta[0])).toBe(false);
  });

  it('shows errors and retries without silently allowing submission', () => {
    const getTicketOptions = vi
      .fn()
      .mockReturnValueOnce(throwError(() => new Error('unavailable')))
      .mockReturnValueOnce(of({ ...OPTIONS, jobTypes: [] }))
      .mockReturnValueOnce(of(OPTIONS));
    const fixture = render(getTicketOptions);
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(
      'Could not load',
    );
    fixture.componentInstance.onSubmit();
    expect(close).not.toHaveBeenCalled();
    fixture.componentInstance.loadOptions();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(
      'incomplete',
    );
    fixture.componentInstance.loadOptions();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
    expect(fixture.componentInstance.form.get('jobType')?.value).toBe('Frontend');
  });
});
