import { AttachmentAttributeModel, AttachmentMetadataModel, TAILORMAP_API_V1_SERVICE } from '@tailormap-viewer/api';
import { formatDate } from '@angular/common';
import { inject, Injectable, LOCALE_ID } from '@angular/core';
import { selectViewerId } from '../state';
import { Store } from '@ngrx/store';

@Injectable({
  providedIn: 'root',
})
export class AttachmentService {
  private locale = inject(LOCALE_ID);
  private api = inject(TAILORMAP_API_V1_SERVICE);
  private store$ = inject(Store);
  private viewerId = this.store$.selectSignal(selectViewerId);

  // SECURITY: attachments are user-uploaded and may be an SVG (or HTML) with embedded script.
  // The backend serves them with `Content-Security-Policy: sandbox` + `X-Content-Type-Options:
  // nosniff`, so opening the URL as a document (new tab, `<iframe>`, `<object>`) can't run script
  // in our origin. Showing it as an image (`<img>`, CSS background, also via a `data:` URL bound
  // with `[src]`) is safe too: browsers never run script in SVG images. Never fetch the bytes and
  // inject the markup into the DOM (`innerHTML`, `bypassSecurityTrust*`, `MatIconRegistry`)
  // without sanitizing it first. See tailormap-api AttachmentsController and HTM-2438.
  public getAttachmentUrl(layerId: string, attachment: AttachmentMetadataModel) {
    return this.api.getAttachmentUrl({ applicationId: this.viewerId() || '', layerId, attachmentId: attachment.attachmentId });
  }

  public getAttachmentTooltip(attachment: AttachmentMetadataModel) {
    const createdAt = formatDate(attachment.createdAt, 'short', this.locale);
    let tooltip = $localize`:@@core.edit.attachment.tooltip.added-on-by:Added on ${createdAt} by ${attachment.createdBy}`;
    const sizeKB = new Intl.NumberFormat(this.locale, { maximumFractionDigits: 1 }).format(attachment.attachmentSize / 1024);
    tooltip += '\n' + $localize`:@@core.edit.attachment.tooltip.size:Size: ${sizeKB} KB`;
    if (attachment.description) {
      tooltip += '\n' + $localize`:@@core.edit.attachment.tooltip.description:Description: ${attachment.description}`;
    }
    return tooltip;
  }

  public getNewAttachmentTooltip(attribute: AttachmentAttributeModel, file: File, sizeExceeded: boolean) {
    if (sizeExceeded) {
      const maxSizeMB = new Intl.NumberFormat(this.locale, { maximumFractionDigits: 1 }).format(attribute.maxAttachmentSize! / (1024 * 1024));
      const fileSizeMB = new Intl.NumberFormat(this.locale, { maximumFractionDigits: 1 }).format(file.size / (1024 * 1024));
      return $localize`:@@core.edit.attachment.tooltip.max-size-exceeded:File size (${fileSizeMB} MB) exceeds maximum allowed size of ${maxSizeMB} MB`;
    } else {
      const fileSizeKB = new Intl.NumberFormat(this.locale, { maximumFractionDigits: 1 }).format(file.size / 1024);
      return `${file.name} (${fileSizeKB} KB)`;
    }
  }
}
