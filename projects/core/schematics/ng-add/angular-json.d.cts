export interface TailormapLibraryConfig {
  provider?: string;
  icons?: boolean;
  rootAssets?: boolean;
  styles?: string[];
  translations?: Record<string, string>;
}

export function addLibraryToProject(project: Record<string, any>, packageName: string, config: TailormapLibraryConfig): string[];
