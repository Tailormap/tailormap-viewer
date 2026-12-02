import type { ProjectLike } from './angular-json.cjs';
export function findPeerLibraries(
  packageJson: { peerDependencies?: Record<string, string> },
  isTailormapLibrary: (packageName: string) => boolean,
): string[];

export function hasProviderCall(source: string, provider: string): boolean;

export function getMainFile(project: ProjectLike): string | undefined;
