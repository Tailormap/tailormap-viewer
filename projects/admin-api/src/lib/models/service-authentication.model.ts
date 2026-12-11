export interface ServiceAuthenticationModel {
  method: 'password';
  username: string;
  /** Only sent to the API, never returned by it. An empty password on update keeps the stored password. */
  password?: string;
}
