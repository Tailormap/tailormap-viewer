declare function $localize(messageParts: TemplateStringsArray, ...expressions: readonly any[]): string;

declare module '@dragdroptouch/drag-drop-touch' {
  export interface DragDropTouchConfiguration {
    allowDragScroll?: boolean;
    contextMenuDelayMS?: number;
    dragImageOpacity?: number;
    dragScrollPercentage?: number;
    dragScrollSpeed?: number;
    dragThresholdPixels?: number;
    forceListen?: boolean;
    isPressHoldMode?: boolean;
    pressHoldDelayMS?: number;
    pressHoldMargin?: number;
    pressHoldThresholdPixels?: number;
  }
  export function enableDragDropTouch(dragRoot?: Document | Element, dropRoot?: Document | Element, options?: DragDropTouchConfiguration): void;
}
