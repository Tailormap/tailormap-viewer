import { TailormapApiConstants } from '../services/tailormap-api.constants';

export class UploadedFileHelper {
  public static getUrlForFile(id: string, category: string, fileName: string = 't') {
    return `${TailormapApiConstants.BASE_URL}/uploads/${category}/${id}/${fileName}`;
  }

  public static getAdminUrlForFile(id: string, category: string, fileName: string = 't') {
    return `${TailormapApiConstants.BASE_URL}/admin/uploads/download/${category}/${id}/${fileName}`;
  }

}
