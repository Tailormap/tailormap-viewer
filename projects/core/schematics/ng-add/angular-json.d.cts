export interface TailormapLibraryConfig {
  tailormapVersion?: string;
  provider?: string;
  icons?: boolean;
  rootAssets?: boolean;
  styles?: string[];
  translations?: Record<string, string>;
}

export function resolveProjectName(angularJson: { projects?: Record<string, any> }, projectOption?: string): string;

export function addLibraryToProject(project: Record<string, any>, packageName: string, config: TailormapLibraryConfig): string[];
