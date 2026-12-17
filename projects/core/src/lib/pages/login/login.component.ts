import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AuthenticatedUserService, LoginConfigurationModel, TAILORMAP_SECURITY_API_V1_SERVICE,
  UserResponseModel,
} from '@tailormap-viewer/api';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute } from '@angular/router';
import { Location, AsyncPipe, LocationStrategy } from '@angular/common';
import { LoginFormComponent } from './login-form/login-form.component';
import { PasswordResetRequestFormComponent } from './password-reset-request-form/password-reset-request-form.component';

export interface RouterNavigationState {
  hasInsufficientRights?: boolean;
  userName?: string;
  routeBeforeLogin?: string;
}

@Component({
    selector: 'tm-login',
    templateUrl: './login.component.html',
    styleUrls: ['./login.component.css'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        LoginFormComponent,
        PasswordResetRequestFormComponent,
        AsyncPipe,
    ],
})
export class LoginComponent implements OnInit {
  private api = inject(TAILORMAP_SECURITY_API_V1_SERVICE);
  private authenticatedUserService = inject(AuthenticatedUserService);
  private dialog = inject(MatDialog);
  private location = inject(Location);
  private locationStrategy = inject(LocationStrategy);
  private route = inject(ActivatedRoute);


  public login$ = (username: string, password: string) => this.api.login$(username, password);
  public requestPasswordReset$ = (email: string):Observable<boolean> => this.api.requestPasswordReset$(email);
  public loginConfiguration$: Observable<LoginConfigurationModel>;
  /**
   * Router URL to return to after logging in. This is relative to the base href (for example `/app/default`), so it
   * must be converted with `LocationStrategy.prepareExternalUrl()` before being used as a browser URL; otherwise the
   * user ends up at the root of the host instead of the deployment path (for example a pull request deployment).
   */
  public routeBeforeLogin: string;
  public insufficientRightsMessage: string | undefined;
  public showPasswordResetForm = false;
  public alwaysShowLoginForm = this.route.snapshot.data['alwaysShowLoginForm'] === true;

  constructor() {
    const routerState = this.location.getState();
    const state: RouterNavigationState = this.isRouterNavigationState(routerState) ? routerState : {};
    this.loginConfiguration$ = this.api.getLoginConfiguration$();
    this.routeBeforeLogin = state.routeBeforeLogin || '/';
    const userLabel = state ? $localize `:@@core.login.as:as ${state['userName']}` : '';
    this.insufficientRightsMessage = state && state['hasInsufficientRights']
      // eslint-disable-next-line max-len
      ? $localize `:@@core.login.insufficient-rights-error:You are logged in ${userLabel} but do not have proper roles to access the application. Please contact your administrator.`
      : undefined;
  }

  public ngOnInit() {
    this.dialog.closeAll();
  }

  public loggedIn($event: UserResponseModel) {
    this.authenticatedUserService.setUserDetails($event);
    window.location.href = this.locationStrategy.prepareExternalUrl(this.routeBeforeLogin);
  }

  public onRequestPasswordReset() {
    this.showPasswordResetForm = true;
  }

  public onBackToLogin() {
    this.showPasswordResetForm = false;
  }

  private isRouterNavigationState(obj: unknown): obj is RouterNavigationState {
    // check if obj is an object
    if (typeof obj === 'object' && !Array.isArray(obj) && obj !== null) {
      return ('routeBeforeLogin' in obj || 'hasInsufficientRights' in obj);
    }
    return false;
  }

}
