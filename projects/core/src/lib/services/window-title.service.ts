import { DOCUMENT, inject, Service } from '@angular/core';

@Service()
export class WindowTitleService {

  private defaultTitle = 'Tailormap';
  private title: string | null = null;
  private document = inject(DOCUMENT);

  public setTitle(title: string | null): void {
    this.title = title;
    this.updateWindowTitle();
  }

  public clearTitle(): void {
    this.title = null;
    this.updateWindowTitle();
  }

  public overrideDefaultTitle(title: string): void {
    this.defaultTitle = title;
    this.updateWindowTitle();
  }

  private updateWindowTitle(): void {
    if (this.title) {
      this.document.title = this.title;
    } else {
      this.document.title = this.defaultTitle;
    }
  }

}
