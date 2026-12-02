export function findPeerLibraries(
  packageJson: { peerDependencies?: Record<string, string> },
  isTailormapLibrary: (packageName: string) => boolean,
): string[];

export function hasProviderCall(source: string, provider: string): boolean;

export function getMainFile(project: Record<string, any>): string | undefined;
