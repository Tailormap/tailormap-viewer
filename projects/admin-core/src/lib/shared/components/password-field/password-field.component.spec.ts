import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/angular';
import { PasswordFieldComponent } from './password-field.component';
import userEvent from '@testing-library/user-event';
import { Component } from '@angular/core';

@Component({
  imports: [PasswordFieldComponent],
  template: '<tm-admin-password-field label="Password"><span hint>Leave empty</span></tm-admin-password-field>',
})
class PasswordFieldWithHintComponent {}

describe('PasswordFieldComponent', () => {

  test('should render', async () => {
    const changed = vi.fn();
    await render(PasswordFieldComponent, {
      imports: [],
      inputs: {
        value: 'secret',
        label: 'Password',
      },
      on: { changed: changed },
    });
    expect(await screen.findByText('Password')).toBeInTheDocument();
    expect(await screen.findByRole('button')).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button'));
    expect(await screen.findByRole('textbox')).toBeInTheDocument();
    expect(await screen.findByRole('textbox')).toHaveValue('secret');
    await userEvent.type(await screen.findByRole('textbox'), '123');
    expect(changed).toHaveBeenCalledWith('secret123');
  });

  test('shows a projected hint below the field', async () => {
    await render(PasswordFieldWithHintComponent);
    expect(screen.getByText('Leave empty').closest('.mat-mdc-form-field-hint-wrapper')).not.toBeNull();
  });

});
