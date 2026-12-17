export interface TailormapLibraryConfig {
  tailormapVersion?: string;
  provider?: string;
  icons?: boolean;
  rootAssets?: boolean;
  styles?: string[];
  allowedCommonJsDependencies?: string[];
  translations?: Record<string, string>;
}

export function resolveProjectName(angularJson: { projects?: Record<string, any> }, projectOption?: string): string;

export interface TargetLike {
  builder: string;
  options?: Record<string, any>;
}

export interface ProjectLike {
  extensions: Record<string, any>;
  targets: { get(name: string): TargetLike | undefined };
}

export function addLibraryToProject(project: ProjectLike, packageName: string, config: TailormapLibraryConfig, assetPath?: string): string[];
