import { afterEach, beforeEach, describe, test, expect, vi } from 'vitest';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { provideLuxonDateAdapter } from '@angular/material-luxon-adapter';
import { OIDCConfigurationModel } from '@tailormap-admin/admin-api';
import { OIDCConfigurationFormComponent } from './oidc-configuration-form.component';
import { OIDCConfigurationService } from '../services/oidc-configuration.service';
import { SelectUploadComponent } from '../../shared/components/select-upload/select-upload-button/select-upload.component';

const oidcConfiguration: OIDCConfigurationModel = {
  id: 1,
  name: 'Entra',
  clientId: 'client',
  clientSecretHint: 'abc',
  clientSecretExpiry: null,
  issuerUrl: 'https://login.example.com/v2.0',
  userNameAttribute: 'name',
};

const setup = async (configuration: OIDCConfigurationModel | null) => {
  const ue = userEvent.setup({ advanceTimers: vi.advanceTimersByTimeAsync });
  const updateFn = vi.fn();
  await render(OIDCConfigurationFormComponent, {
    inputs: { oidcConfiguration: configuration },
    on: { updateOIDCConfiguration: updateFn },
    providers: [ provideLuxonDateAdapter(), { provide: OIDCConfigurationService, useValue: {} }],
    configureTestBed: tb => tb.overrideComponent(OIDCConfigurationFormComponent, {
      remove: { imports: [SelectUploadComponent] },
      add: { schemas: [NO_ERRORS_SCHEMA] },
    }),
  });
  return { ue, updateFn };
};

describe('OIDCConfigurationFormComponent', () => {

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  test('keeps the stored client secret when the field is left empty', async () => {
    const { ue, updateFn } = await setup(oidcConfiguration);
    expect(screen.getByText(/The current client secret starts with/)).toHaveTextContent('abc');
    await ue.type(screen.getByPlaceholderText('Name'), ' changed');
    await vi.waitFor(() => {
      expect(updateFn).toHaveBeenCalledWith(expect.objectContaining({ name: 'Entra changed', clientSecret: undefined }));
    });
  });

  test('requires a client secret for a new configuration', async () => {
    const { ue, updateFn } = await setup(null);
    expect(screen.queryByText(/The current client secret starts with/)).not.toBeInTheDocument();
    await ue.type(screen.getByPlaceholderText('Name'), 'Entra');
    await ue.type(screen.getByRole('textbox', { name: 'Issuer URL' }), 'https://login.example.com/v2.0');
    await ue.type(screen.getByRole('textbox', { name: 'Client ID' }), 'client');
    await vi.advanceTimersByTimeAsync(300);
    expect(updateFn).not.toHaveBeenCalled();
    await ue.type(screen.getByLabelText('Client Secret'), 'secret');
    await vi.waitFor(() => {
      expect(updateFn).toHaveBeenCalledWith(expect.objectContaining({ name: 'Entra', clientSecret: 'secret' }));
    });
  });

});
