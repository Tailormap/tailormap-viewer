import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { LoginFormComponent } from './login-form.component';
import { ReactiveFormsModule } from '@angular/forms';
import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { of } from 'rxjs';
import { UserResponseModel } from '@tailormap-viewer/api';
import { AutoFocusDirective } from '@tailormap-viewer/shared';

describe('LoginFormComponent', () => {

  test('should render', async () => {
    const mockLoginConfiguration = {
      hideLoginForm: false,
      enablePasswordReset: true,
      ssoLinks: [],
    };
    await render(LoginFormComponent, {
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      imports: [
        ReactiveFormsModule,
      ],
      declarations: [
        AutoFocusDirective,
      ],
      inputs: {
        loginConfiguration: mockLoginConfiguration,
      },
    });
    expect(screen.getByText('Username'));
    expect(screen.getByText('Password'));
    expect(await screen.findByRole('button', { name: /login/i })).toBeInTheDocument();
  });

  test('triggers login method', async () => {
    const mockLoginConfiguration = {
      hideLoginForm: false,
      enablePasswordReset: true,
      ssoLinks: [],
    };
    const loginFn = vi.fn(() => of<UserResponseModel>({
      isAuthenticated: true,
      username: 'user',
      roles: [],
      groupProperties: [],
      properties: [],
    }));
    const loggedIn = vi.fn();
    await render(LoginFormComponent, {
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      on: { loggedIn },
      inputs: {
        login$: loginFn,
        loginConfiguration: mockLoginConfiguration,
      },
      imports: [
        ReactiveFormsModule,
      ],
      declarations: [
        AutoFocusDirective,
      ],
    });
    const nameControl = await screen.getByLabelText('Username');
    const passwordControl = await screen.getByLabelText('Password');
    await userEvent.type(nameControl, 'my_username');
    await userEvent.type(passwordControl, 'p@ssw0rd');
    await userEvent.click(await screen.findByRole('button', { name: /login/i }));
    expect(loginFn).toHaveBeenCalledWith('my_username', 'p@ssw0rd');
    expect(loggedIn).toHaveBeenCalledWith({ isAuthenticated: true, username: 'user', roles: [], groupProperties: [], properties: [] });
  });

  const ssoOnlyLoginConfiguration = {
    hideLoginForm: true,
    enablePasswordReset: false,
    ssoLinks: [{ name: 'My organisation', url: '/api/oauth2/authorization/1', showForViewer: true }],
  };

  test('hides the login form when the login configuration hides it', async () => {
    await render(LoginFormComponent, {
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      imports: [ReactiveFormsModule],
      inputs: { loginConfiguration: ssoOnlyLoginConfiguration },
    });
    expect(await screen.findByRole('button', { name: 'My organisation' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Username')).not.toBeInTheDocument();
  });

  test('shows the hidden login form expanded with alwaysShowLoginForm', async () => {
    await render(LoginFormComponent, {
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      imports: [ReactiveFormsModule],
      inputs: { loginConfiguration: ssoOnlyLoginConfiguration, alwaysShowLoginForm: true },
    });
    expect(await screen.findByRole('button', { name: 'My organisation' })).toBeInTheDocument();
    expect(screen.getByLabelText('Username')).toBeVisible();
    expect(screen.getByLabelText('Password')).toBeVisible();
  });

});
