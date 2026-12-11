import {
  Component,
  EnvironmentProviders,
  provideZoneChangeDetection,
  provideZonelessChangeDetection,
  signal,
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { NgxTooltipComponent } from './ngx-tooltip.component';

/**
 * Shared specs for NgxTooltipComponent, run once per change detection mode:
 * - `zoneless`: ngx-tooltip.component.spec.ts
 * - `zone`:     ngx-tooltip.component.zone.spec.ts (needs the zone.js polyfills,
 *               see the `zone` configuration of the ngx-tooltip test target)
 */
export type ChangeDetectionMode = 'zoneless' | 'zone';

type Trigger = 'hover' | 'focus' | 'click';

declare const Zone: { root: { run<T>(fn: () => T): T } };

@Component({
  imports: [NgxTooltipComponent],
  template: `
    <ngx-tooltip
      [open]="open()"
      [triggerActions]="triggerActions()"
      [arrow]="arrow()"
      [dialogMinMaxSizes]="dialogMinMaxSizes()"
      [tooltipClass]="tooltipClass()"
      [enterDelay]="0"
      [leaveDelay]="0"
      (onOpen$)="openCount = openCount + 1"
      (onClose$)="closeCount = closeCount + 1"
    >
      <button class="relative-element">Anchor</button>
      <span class="message">Tooltip message</span>
    </ngx-tooltip>
    <ngx-tooltip class="second-tooltip">
      <button class="relative-element">Second anchor</button>
      <span class="message">Second message</span>
    </ngx-tooltip>
    <button class="outside">Outside</button>
  `,
})
export class TooltipHostComponent {
  open = signal(false);
  triggerActions = signal<Trigger[]>(['hover', 'focus']);
  arrow = signal(false);
  dialogMinMaxSizes = signal<{ dialogMaxHeight?: number } | undefined>(
    undefined
  );
  tooltipClass = signal<string | undefined>(undefined);
  openCount = 0;
  closeCount = 0;
}

export const changeDetectionProviders = (
  mode: ChangeDetectionMode
): EnvironmentProviders =>
  mode === 'zone'
    ? provideZoneChangeDetection()
    : provideZonelessChangeDetection();

/**
 * Runs a callback the way the browser runs a ResizeObserver callback:
 * zone.js does not patch ResizeObserver, so in zone mode it runs in the root
 * zone, outside of Angular's zone.
 */
export const runLikeNativeResizeObserver = (
  mode: ChangeDetectionMode,
  callback: () => void
) =>
  mode === 'zone'
    ? Zone.root.run(() => queueMicrotask(callback))
    : queueMicrotask(callback);

/** Replaces ResizeObserver with one that fires once, right after `observe`. */
export const stubFiringResizeObserver = (mode: ChangeDetectionMode) =>
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private callback: () => void) {}
      observe = vi.fn(() =>
        runLikeNativeResizeObserver(mode, () => this.callback())
      );
      disconnect = vi.fn();
    }
  );

export function describeNgxTooltipComponent(mode: ChangeDetectionMode) {
  describe(`NgxTooltipComponent (${mode})`, () => {
    let fixture: ComponentFixture<TooltipHostComponent>;
    let host: TooltipHostComponent;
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
        imports: [TooltipHostComponent],
        providers: [changeDetectionProviders(mode)],
      }).compileComponents();

      fixture = TestBed.createComponent(TooltipHostComponent);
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

    it('gives every tooltip instance a unique id, even when created in the same tick', () => {
      const dialogs = [
        ...root.querySelectorAll<HTMLElement>('.ngxTooltip-dialog-with-bridge'),
      ];
      const anchors = [
        ...root.querySelectorAll<HTMLElement>('.ngxTooltip-relative-element'),
      ];

      expect(dialogs.length).toBe(2);
      expect(dialogs[0].id).not.toBe(dialogs[1].id);
      dialogs.forEach((d, i) =>
        expect(anchors[i].getAttribute('popovertarget')).toBe(d.id)
      );
    });

    it('applies tooltipClass on the tooltip element', () => {
      const tooltip = root.querySelector('.ngxTooltip-tooltip') as HTMLElement;
      expect(tooltip.className.trim()).toBe('ngxTooltip-tooltip');

      host.tooltipClass.set('custom-tooltip');
      fixture.detectChanges();

      expect(tooltip.classList).toContain('custom-tooltip');
      expect(tooltip.classList).toContain('ngxTooltip-tooltip');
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

    describe('automatic rendering', () => {
      beforeEach(() => {
        stubFiringResizeObserver(mode);
        // Render like an application does: on its own, without manual
        // fixture.detectChanges() calls (zoneless fixtures do this by default).
        fixture.autoDetectChanges();
      });

      afterEach(() => vi.unstubAllGlobals());

      it('positions and reveals the dialog without manual change detection', async () => {
        host.open.set(true);

        await vi.waitFor(() => {
          expect(dialog().style.visibility).toBe('visible');
          expect(dialog().className).toMatch(/ngxTooltip-placement-/);
          expect(dialog().classList).toContain('ngxTooltip-show');
        });
        expect(dialog().showPopover).toHaveBeenCalled();
      });

      it('hides the dialog again when open becomes false', async () => {
        host.open.set(true);
        await vi.waitFor(() =>
          expect(dialog().style.visibility).toBe('visible')
        );

        host.open.set(false);

        await vi.waitFor(() => {
          expect(dialog().hidePopover).toHaveBeenCalled();
          expect(dialog().className).not.toMatch(/ngxTooltip-placement-/);
        });
      });
    });
  });
}
