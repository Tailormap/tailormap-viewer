export function checkTailormapVersion(
  required: string | undefined,
  installed: string,
  satisfies: (version: string, range: string, options: { includePrerelease: boolean }) => boolean,
): string | null;
