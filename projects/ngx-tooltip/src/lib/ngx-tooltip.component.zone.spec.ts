import { NgZone } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { NgxTooltipComponent } from './ngx-tooltip.component';
import {
  changeDetectionProviders,
  describeNgxTooltipComponent,
  stubFiringResizeObserver,
  TooltipHostComponent,
} from './ngx-tooltip.component.spec-suite';

// zone.js based change detection (apps that still load zone.js).
// Runs with the zone.js polyfills: `ng test ngx-tooltip --configuration zone`.
describeNgxTooltipComponent('zone');

describe('NgxTooltipComponent (zone) - zone notification', () => {
  const originalShowPopover = HTMLElement.prototype.showPopover;

  beforeEach(() => {
    HTMLElement.prototype.showPopover = vi.fn();
    stubFiringResizeObserver('zone');
  });

  afterEach(() => {
    HTMLElement.prototype.showPopover = originalShowPopover;
    vi.unstubAllGlobals();
  });

  // Angular < 18 only runs change detection when the Angular zone becomes
  // stable (onMicrotaskEmpty); signal writes made outside the zone do not
  // schedule it. The ResizeObserver callback that positions the dialog runs
  // outside the zone, so it must re-enter it, otherwise on Angular 17 the
  // dialog stays `visibility: hidden` until an unrelated event happens.
  it('notifies the Angular zone after the dialog has been positioned and revealed', async () => {
    await TestBed.configureTestingModule({
      imports: [TooltipHostComponent],
      providers: [changeDetectionProviders('zone')],
    }).compileComponents();

    const fixture = TestBed.createComponent(TooltipHostComponent);
    fixture.detectChanges();

    const tooltip = fixture.debugElement
      .query((el) => el.componentInstance instanceof NgxTooltipComponent)
      .componentInstance as NgxTooltipComponent;

    const visibilityAtZoneTurnEnd: (string | undefined)[] = [];
    const subscription = TestBed.inject(NgZone).onMicrotaskEmpty.subscribe(
      () =>
        visibilityAtZoneTurnEnd.push(
          tooltip.dialogPositionStyle().value.visibility
        )
    );

    fixture.componentInstance.open.set(true);
    fixture.detectChanges();

    await vi.waitFor(() =>
      expect(tooltip.dialogPositionStyle().value.visibility).toBe('visible')
    );
    await vi.waitFor(() => expect(visibilityAtZoneTurnEnd).toContain('visible'));

    subscription.unsubscribe();
  });
});
