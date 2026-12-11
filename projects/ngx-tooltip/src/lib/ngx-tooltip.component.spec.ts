import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { NgxTooltipComponent } from './ngx-tooltip.component';

type Trigger = 'hover' | 'focus' | 'click';

@Component({
  imports: [NgxTooltipComponent],
  template: `
    <ngx-tooltip
      [open]="open()"
      [triggerActions]="triggerActions()"
      [arrow]="arrow()"
      [dialogMinMaxSizes]="dialogMinMaxSizes()"
      [enterDelay]="0"
      [leaveDelay]="0"
      (onOpen$)="openCount = openCount + 1"
      (onClose$)="closeCount = closeCount + 1"
    >
      <button class="relative-element">Anchor</button>
      <span class="message">Tooltip message</span>
    </ngx-tooltip>
    <button class="outside">Outside</button>
  `,
})
class HostComponent {
  open = signal(false);
  triggerActions = signal<Trigger[]>(['hover', 'focus']);
  arrow = signal(false);
  dialogMinMaxSizes = signal<{ dialogMaxHeight?: number } | undefined>(
    undefined
  );
  openCount = 0;
  closeCount = 0;
}

describe('NgxTooltipComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  let root: HTMLElement;

  const relativeElement = () =>
    root.querySelector('.ngxTooltip-relative-element') as HTMLElement;
  const dialog = () =>
    root.querySelector('.ngxTooltip-dialog-with-bridge') as HTMLElement;

  // jsdom implements neither the Popover API nor ResizeObserver.
  const originalShowPopover = HTMLElement.prototype.showPopover;
  const originalHidePopover = HTMLElement.prototype.hidePopover;

  beforeEach(async () => {
    HTMLElement.prototype.showPopover = vi.fn();
    HTMLElement.prototype.hidePopover = vi.fn();

    await TestBed.configureTestingModule({
      imports: [HostComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    root = fixture.nativeElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    HTMLElement.prototype.showPopover = originalShowPopover;
    HTMLElement.prototype.hidePopover = originalHidePopover;
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('projects the relative element and the message', () => {
    expect(relativeElement().textContent).toContain('Anchor');
    expect(dialog().textContent).toContain('Tooltip message');
  });

  it('renders the dialog as a manual popover linked to the relative element', () => {
    expect(dialog().getAttribute('popover')).toBe('manual');
    expect(dialog().getAttribute('role')).toBe('tooltip');
    expect(relativeElement().getAttribute('popovertarget')).toBe(
      dialog().getAttribute('id')
    );
  });

  it('applies dialogMaxHeight as max-height on the tooltip only when provided', () => {
    const tooltip = root.querySelector('.ngxTooltip-tooltip') as HTMLElement;
    expect(tooltip.style.maxHeight).toBe('');

    host.dialogMinMaxSizes.set({ dialogMaxHeight: 200 });
    fixture.detectChanges();

    expect(tooltip.style.maxHeight).toBe('200px');
  });

  it('renders the arrow only when arrow is enabled', () => {
    expect(root.querySelector('ngx-tooltip-arrow')).toBeNull();

    host.arrow.set(true);
    fixture.detectChanges();

    expect(root.querySelector('ngx-tooltip-arrow')).not.toBeNull();
  });

  describe('hover trigger', () => {
    it('emits onOpen$ on mouseenter and onClose$ on mouseleave', () => {
      relativeElement().dispatchEvent(new MouseEvent('mouseenter'));
      expect(host.openCount).toBe(1);

      relativeElement().dispatchEvent(
        new MouseEvent('mouseleave', { relatedTarget: document.body })
      );
      expect(host.closeCount).toBe(1);
    });

    it('does not emit onClose$ when the pointer moves into the dialog', () => {
      relativeElement().dispatchEvent(
        new MouseEvent('mouseleave', { relatedTarget: dialog() })
      );
      expect(host.closeCount).toBe(0);
    });
  });

  describe('focus trigger', () => {
    it('emits onOpen$ on focusin and onClose$ on focusout', () => {
      relativeElement().dispatchEvent(
        new FocusEvent('focusin', { bubbles: true })
      );
      expect(host.openCount).toBe(1);

      relativeElement().dispatchEvent(
        new FocusEvent('focusout', {
          bubbles: true,
          relatedTarget: root.querySelector('.outside'),
        })
      );
      expect(host.closeCount).toBe(1);
    });
  });

  describe('click trigger', () => {
    beforeEach(() => {
      host.triggerActions.set(['click']);
      fixture.detectChanges();
    });

    it('ignores hover when only click is enabled', () => {
      relativeElement().dispatchEvent(new MouseEvent('mouseenter'));
      expect(host.openCount).toBe(0);
    });

    it('emits onOpen$ on click', () => {
      relativeElement().click();
      expect(host.openCount).toBe(1);
    });
  });

  describe('controlled open state', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.stubGlobal(
        'ResizeObserver',
        class {
          observe = vi.fn();
          disconnect = vi.fn();
        }
      );
    });

    afterEach(() => vi.unstubAllGlobals());

    it('shows the popover after enterDelay when open becomes true', async () => {
      host.open.set(true);
      fixture.detectChanges();
      await vi.runAllTimersAsync();

      expect(dialog().showPopover).toHaveBeenCalled();
    });

    it('hides the popover after leaveDelay when open becomes false', async () => {
      host.open.set(true);
      fixture.detectChanges();
      await vi.runAllTimersAsync();

      host.open.set(false);
      fixture.detectChanges();
      await vi.runAllTimersAsync();

      expect(dialog().hidePopover).toHaveBeenCalled();
    });

    it('does not show the popover when closed before enterDelay elapses', async () => {
      host.open.set(true);
      fixture.detectChanges();
      host.open.set(false);
      fixture.detectChanges();
      await vi.runAllTimersAsync();

      expect(dialog().showPopover).not.toHaveBeenCalled();
    });

    it('emits onClose$ when clicking outside with the click trigger', async () => {
      host.triggerActions.set(['click']);
      host.open.set(true);
      fixture.detectChanges();
      await vi.runAllTimersAsync();
      fixture.detectChanges();

      (root.querySelector('.outside') as HTMLElement).click();
      expect(host.closeCount).toBe(1);
    });
  });
});
