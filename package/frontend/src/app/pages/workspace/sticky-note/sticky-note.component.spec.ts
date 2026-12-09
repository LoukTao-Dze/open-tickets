import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { EnumWorkspaceItemType } from '../../../enum/workspace.enum';
import { StickyNoteComponent } from './sticky-note.component';

describe('StickyNoteComponent', () => {
  let fixture: ComponentFixture<StickyNoteComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StickyNoteComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(StickyNoteComponent);
    fixture.componentInstance.note = {
      id: 1,
      projectId: 'project-1',
      type: EnumWorkspaceItemType.STICKY_NOTE,
      x: 0,
      y: 0,
      width: 200,
      height: 200,
      zIndex: 1,
      label: 'Test',
      content: 'Hello',
      bgColor: '#fff',
      textColor: '#000',
      rotation: 0,
      icon: 'note',
      fontSize: 16,
    };
    fixture.componentInstance.isContentEditing = true;
    fixture.detectChanges();
  });

  it('should stop toolbar button pointerdown from bubbling to the canvas drag handler', () => {
    let bubbled = false;
    fixture.nativeElement.addEventListener('pointerdown', () => {
      bubbled = true;
    });

    const button = fixture.nativeElement.querySelector('.sticky-note-toolbar-button');
    expect(button).not.toBeNull();

    button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));

    expect(bubbled).toBe(false);
  });

  it('does not rotate the note by zero degrees when a random rotation is chosen', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);

    fixture.componentInstance.toggleRotation();

    expect(fixture.componentInstance.note.rotation).toBe(1);
  });

  it('only enables the double-clicked field for editing', async () => {
    const component = fixture.componentInstance;
    component.isContentEditing = false;
    vi.spyOn(component, 'updateActiveFormats').mockImplementation(() => {});
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const label: HTMLInputElement = fixture.nativeElement.querySelector('.sticky-note-label');
    const content: HTMLElement = fixture.nativeElement.querySelector('.sticky-note-content');

    label.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    fixture.detectChanges();
    expect(label.readOnly).toBe(false);
    expect(content.getAttribute('contenteditable')).toBe('false');

    await Promise.resolve();
    component.stopEditingLabel();
    content.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    fixture.detectChanges();
    await Promise.resolve();
    expect(label.readOnly).toBe(true);
    expect(content.getAttribute('contenteditable')).toBe('true');
  });

  it('focuses the content when editing starts before the next change detection', async () => {
    const component = fixture.componentInstance;
    component.isContentEditing = false;
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    vi.spyOn(component, 'updateActiveFormats').mockImplementation(() => {});
    const content: HTMLElement = fixture.nativeElement.querySelector('.sticky-note-content');

    content.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    await Promise.resolve();

    expect(document.activeElement).toBe(content);
  });

  it('changes only the selected text across formatted nodes and keeps it after rendering', async () => {
    const component = fixture.componentInstance;
    component.note.content = 'Hello <strong>world</strong>!';
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    vi.spyOn(component, 'updateActiveFormats').mockImplementation(() => {});
    const content: HTMLElement = fixture.nativeElement.querySelector('.sticky-note-content');
    const range = document.createRange();
    range.setStart(content.firstChild!, 3);
    range.setEnd(content.querySelector('strong')!.firstChild!, 3);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    component.onContentSelectionChange(content);

    component.setContentFontSize('24', content);
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await new Promise<void>((resolve) => setTimeout(resolve));

    expect(content.textContent).toBe('Hello world!');
    expect([...content.querySelectorAll('.sticky-note-font-size-24')].map((node) => node.textContent))
      .toEqual(['lo ', 'wor']);
    expect(content.querySelector('strong')?.textContent).toBe('world');
    expect(selection.toString()).toBe('lo wor');
    expect(component.note.fontSize).toBe(16);
    expect(component.note.content).toContain('sticky-note-font-size-24');

    component.setContentFontSize('12', content);
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await new Promise<void>((resolve) => setTimeout(resolve));
    expect([...content.querySelectorAll('.sticky-note-font-size-12')].map((node) => node.textContent))
      .toEqual(['lo ', 'wor']);
    expect(selection.toString()).toBe('lo wor');
  });

  it('does not resize the note when no text is selected', () => {
    const component = fixture.componentInstance;
    const content: HTMLElement = fixture.nativeElement.querySelector('.sticky-note-content');
    const selection = window.getSelection()!;
    selection.collapse(content.firstChild!, 1);
    vi.spyOn(component, 'updateActiveFormats').mockImplementation(() => {});
    component.onContentSelectionChange(content);

    component.setContentFontSize('24', content);

    expect(component.note.content).toBe('Hello');
    expect(component.note.fontSize).toBe(16);
  });

  it.each([false, true])('preserves a selection across formatted nodes (backward: %s)', (backward) => {
    const component = fixture.componentInstance;
    const content: HTMLElement = fixture.nativeElement.querySelector('.sticky-note-content');
    const formattedText = document.createElement('strong');
    formattedText.textContent = 'world';
    content.append(formattedText);
    vi.spyOn(component, 'updateActiveFormats').mockImplementation(() => {});
    const selection = window.getSelection()!;
    if (backward) {
      selection.setBaseAndExtent(formattedText.firstChild!, 3, content.firstChild!, 2);
    } else {
      selection.setBaseAndExtent(content.firstChild!, 2, formattedText.firstChild!, 3);
    }
    content.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    selection.removeAllRanges();

    component.setContentFontSize('24', content);
    expect([...content.querySelectorAll('.sticky-note-font-size-24')].map((node) => node.textContent))
      .toEqual(['llo', 'wor']);
  });

  it.each(['collapsed', 'outside'])('clears the saved selection when it is %s', (selectionType) => {
    const component = fixture.componentInstance;
    const content: HTMLElement = fixture.nativeElement.querySelector('.sticky-note-content');
    const range = document.createRange();
    range.selectNodeContents(content);
    vi.spyOn(component, 'updateActiveFormats').mockImplementation(() => {});
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    content.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));

    if (selectionType === 'collapsed') {
      selection.collapse(content.firstChild!, 1);
    } else {
      range.selectNodeContents(fixture.nativeElement.querySelector('.sticky-note-toolbar strong'));
      selection.removeAllRanges();
      selection.addRange(range);
    }
    content.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
    component.setContentFontSize('24', content);

    expect(component.note.content).toBe('Hello');
    expect(content.querySelector('.sticky-note-font-size-24')).toBeNull();
  });

  it.each([1, 2])(
    'preserves the caret after Enter creates %i empty lines',
    async (emptyLineCount) => {
      const content: HTMLElement = fixture.nativeElement.querySelector('.sticky-note-content');
      for (let lineIndex = 0; lineIndex < emptyLineCount; lineIndex++) {
        const line = document.createElement('div');
        line.append(document.createElement('br'));
        content.append(line);
      }
      const range = document.createRange();
      range.setStart(content.lastChild!, 0);
      range.collapse(true);
      const selection = window.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
      vi.spyOn(fixture.componentInstance, 'updateActiveFormats').mockImplementation(() => {});

      content.dispatchEvent(new Event('input', { bubbles: true }));
      fixture.detectChanges();
      await new Promise<void>((resolve) => setTimeout(resolve));

      expect(selection.anchorNode).toBe(content.lastChild);
      expect(selection.anchorOffset).toBe(0);
      expect(selection.isCollapsed).toBe(true);
    },
  );

  it('preserves the caret after a Shift+Enter line break', async () => {
    const content: HTMLElement = fixture.nativeElement.querySelector('.sticky-note-content');
    content.append(document.createElement('br'), document.createElement('br'));
    const range = document.createRange();
    const caretOffset = 2;
    range.setStart(content, caretOffset);
    range.collapse(true);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    vi.spyOn(fixture.componentInstance, 'updateActiveFormats').mockImplementation(() => {});

    content.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    await new Promise<void>((resolve) => setTimeout(resolve));

    expect(selection.anchorNode).toBe(content);
    expect(selection.anchorOffset).toBe(caretOffset);
  });
});
