import { Injectable, inject } from '@angular/core';
import { CssHelper } from '@tailormap-viewer/shared';
import { ViewerLayoutService } from '../../../services/viewer-layout/viewer-layout.service';
import { VIEWER_ROOT_ELEMENT } from '../../../viewer-instance/viewer-root-element.token';

@Injectable({
  providedIn: 'root',
})
export class DialogService {
  private layoutService = inject(ViewerLayoutService);
  private rootElement = inject(VIEWER_ROOT_ELEMENT);


  private dialogCount = 0;
  private dialogs: Array<{ id: string; left: number; right: number }> = [];
  private visibleStack: string[] = [];

  public registerDialog(left: number, right: number) {
    const id = `dialog-${++this.dialogCount}`;
    this.dialogs.push({ id, left, right });
    this.updateVisibleStack(id, left, right);
    this.updateStyle();
    return id;
  }

  public unregisterDialog(id: string) {
    this.dialogs = this.dialogs.filter(d => d.id !== id);
    this.visibleStack = this.visibleStack.filter(d => d !== id);
    this.updateStyle();
  }

  public dialogChanged(id: string, left: number, right: number) {
    this.dialogs = this.dialogs.map(dialog => {
      if (dialog.id === id) {
        return { ...dialog, left, right };
      }
      return dialog;
    });
    this.updateVisibleStack(id, left, right);
    this.updateStyle();
  }

  private updateVisibleStack(id: string, left: number, right: number) {
    const visible = left > 0 || right > 0;
    const idx = this.visibleStack.indexOf(id);
    if (visible && idx === -1) {
      this.visibleStack = [ ...this.visibleStack, id ];
    }
    if (!visible && idx !== -1) {
      this.visibleStack = [ ...this.visibleStack.slice(0, idx), ...this.visibleStack.slice(idx + 1) ];
    }
  }

  private updateStyle() {
    const maxDialogLeftWidth = this.dialogs.length === 0
      ? 0
      : Math.max(...this.dialogs.map(d => d.left));
    const maxDialogRightWidth = this.dialogs.length === 0
      ? 0
      : Math.max(...this.dialogs.map(d => d.right));
    CssHelper.setCssVariableValue('--dialog-width-left', `${maxDialogLeftWidth}px`, this.rootElement);
    CssHelper.setCssVariableValue('--dialog-width-right', `${maxDialogRightWidth}px`, this.rootElement);
    this.rootElement.classList.toggle('has-dialog-left', maxDialogLeftWidth > 0);
    this.rootElement.classList.toggle('has-dialog-right', maxDialogRightWidth > 0);
    this.visibleStack.forEach((id, idx) => {
      const dialogEl = this.rootElement.querySelector<HTMLDivElement>(`.${id}`);
      if (!dialogEl) {
        return;
      }
      CssHelper.setCssVariableValue('--dialog-stack-index', `${idx}`, dialogEl);
    });
    this.layoutService.setLeftPadding(maxDialogLeftWidth);
    this.layoutService.setRightPadding(maxDialogRightWidth);
    this.updateToggleLabels(maxDialogLeftWidth, maxDialogRightWidth);
  }

  /**
   * Hides the labels on the background toggle (via the `hide-toggle-labels` class) when the dialogs push the toggle
   * and the controls on the top left into each other. Uses offsetLeft/offsetWidth because those ignore the CSS transforms
   * that move the controls next to the dialogs (which are still transitioning at this point); the transforms are added here,
   * matching the `has-dialog-left` / `has-dialog-right` rules in the base layout.
   */
  private updateToggleLabels(dialogLeft: number, dialogRight: number) {
    const toggleControls = this.rootElement.querySelector<HTMLElement>('.map-controls-right:has(tm-background-layer-toggle)');
    if (!toggleControls) {
      return;
    }
    const leftControls = this.rootElement.querySelector<HTMLElement>('.map-controls-left:not(.map-controls-left--on-bottom)');
    const bodyMargin = parseFloat(getComputedStyle(this.rootElement).getPropertyValue('--body-margin')) || 0;
    // Measure with labels visible, the class is set again before the browser paints
    this.rootElement.classList.remove('hide-toggle-labels');
    const leftEnd = (leftControls ? leftControls.offsetLeft + leftControls.offsetWidth : 0) + dialogLeft;
    const toggleStart = toggleControls.offsetLeft - (dialogRight > 0 ? dialogRight + bodyMargin : 0);
    this.rootElement.classList.toggle('hide-toggle-labels', leftEnd > toggleStart);
  }

}
