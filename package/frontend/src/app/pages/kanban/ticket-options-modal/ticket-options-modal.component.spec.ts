import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { KanbanApiService } from '../../../services/kanban-api.service';
import { ConfirmDialogService } from '../../../shared/confirm-dialog/confirm-dialog.service';
import { TicketOptionsModalComponent } from './ticket-options-modal.component';

describe('TicketOptionsModalComponent', () => {
  const priority = { id: '1', category: 'priority' as const, label: 'Low', icon: null };
  const api = {
    listTicketOptions: vi.fn(),
    createTicketOption: vi.fn(),
    updateTicketOption: vi.fn(),
    deleteTicketOption: vi.fn(),
  };
  const confirm = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    api.listTicketOptions.mockReturnValue(of([priority]));
    confirm.mockReturnValue(of(true));
    TestBed.configureTestingModule({
      imports: [TicketOptionsModalComponent],
      providers: [
        { provide: MatDialogRef, useValue: { close: vi.fn(), disableClose: false } },
        { provide: KanbanApiService, useValue: api },
        { provide: ConfirmDialogService, useValue: { confirm } },
      ],
    });
  });

  it('creates a custom priority, edits it, and deletes it after confirmation', () => {
    const fixture = TestBed.createComponent(TicketOptionsModalComponent);
    fixture.detectChanges();
    const modal = fixture.componentInstance;
    const created = { ...priority, id: '2', label: 'Critical' };
    api.createTicketOption.mockReturnValue(of(created));
    modal.form.controls.label.setValue('  Critical  ');
    modal.save();
    expect(api.createTicketOption).toHaveBeenCalledWith({
      category: 'priority',
      label: 'Critical',
      icon: null,
    });
    expect(modal.visibleOptions).toContainEqual(created);

    api.updateTicketOption.mockReturnValue(of({ ...created, label: 'Major' }));
    modal.edit(created);
    modal.form.controls.label.setValue('Major');
    modal.save();
    expect(api.updateTicketOption).toHaveBeenCalledWith('2', {
      category: 'priority',
      label: 'Major',
      icon: null,
    });
    api.deleteTicketOption.mockReturnValue(of({ id: '2' }));
    modal.delete({ ...created, label: 'Major' });
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining('Existing tickets keep') }),
    );
    expect(api.deleteTicketOption).toHaveBeenCalledWith('2');
    expect(modal.visibleOptions).toEqual([priority]);
  });

  it('validates meta icon names and retains edits on conflict', () => {
    const fixture = TestBed.createComponent(TicketOptionsModalComponent);
    fixture.detectChanges();
    const modal = fixture.componentInstance;
    modal.selectCategory('meta');
    modal.form.patchValue({ label: 'Ready', icon: 'Bad icon' });
    modal.save();
    expect(api.createTicketOption).not.toHaveBeenCalled();
    modal.form.controls.icon.setValue('task_alt');
    api.createTicketOption.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 409 })),
    );
    modal.save();
    expect(modal.error).toContain('already exists');
    expect(modal.form.value).toEqual({ label: 'Ready', icon: 'task_alt' });
  });

  it('provides a keyboard-accessible link to Material Symbols for meta options', () => {
    const fixture = TestBed.createComponent(TicketOptionsModalComponent);
    fixture.detectChanges();
    const categoryButtons: NodeListOf<HTMLButtonElement> =
      fixture.nativeElement.querySelectorAll('.categories button');
    categoryButtons[3].click();
    fixture.detectChanges();
    const link: HTMLAnchorElement = fixture.nativeElement.querySelector('.icon-help');
    expect(link.getAttribute('href')).toBe('https://fonts.google.com/icons');
    expect(link.getAttribute('aria-describedby')).toBe('ticket-option-icon-help');
    expect(link.getAttribute('rel')).toContain('noopener');
    expect(fixture.nativeElement.querySelector('#ticket-option-icon-help').textContent).toContain(
      'Google Fonts',
    );
    expect(fixture.nativeElement.querySelector('label[for="ticket-option-icon"]')).not.toBeNull();
  });

  it('prevents saves when loading options fails and allows retry', () => {
    api.listTicketOptions.mockReturnValueOnce(throwError(() => new Error('offline')));
    const fixture = TestBed.createComponent(TicketOptionsModalComponent);
    fixture.detectChanges();
    const modal = fixture.componentInstance;
    modal.form.controls.label.setValue('New');
    modal.save();
    expect(api.createTicketOption).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(
      'Could not load',
    );
    modal.loadOptions();
    expect(modal.loaded).toBe(true);
    expect(modal.error).toBe('');
  });
});
