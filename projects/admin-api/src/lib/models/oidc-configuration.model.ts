export interface OIDCConfigurationModel {
  id: number;
  name: string;
  clientId: string;
  /** Write-only: the API never returns it. */
  clientSecret?: string;
  /** The first characters of the stored client secret, to recognize it. Read-only. */
  clientSecretHint?: string | null;
  clientSecretExpiry: string | null;
  issuerUrl: string;
  userNameAttribute: string;
  status?: string;
  image?: string | null;
  defaultAuthorities?: string[] | null;
  rolesClaimFilterRegex?: string | null;
  disableAutomaticGroupCreation?: boolean;
}
