import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CheckboxField, SelectField, TextArea, TextField } from './field';

describe('TextField', () => {
  it('ties its label, hint and error to the input', () => {
    render(
      <TextField
        label="Rent per month"
        hint="In dollars."
        error="Enter the monthly rent"
        prefix="$"
        defaultValue=""
      />,
    );

    // The "$" is drawn for sighted users only: the name is just the label.
    const input = screen.getByRole('textbox', { name: 'Rent per month' });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('In dollars. Error: Enter the monthly rent');
  });

  it('uses a given id, and is valid with no error', () => {
    render(<TextField id="listing-title" label="Title" defaultValue="" />);

    const input = screen.getByLabelText('Title');
    expect(input).toHaveAttribute('id', 'listing-title');
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(input).not.toHaveAttribute('aria-describedby');
  });

  it('keeps describedby ids passed in', () => {
    render(
      <>
        <p id="extra">Shown publicly.</p>
        <TextField label="Street" hint="Approximate only." aria-describedby="extra" />
      </>,
    );

    expect(screen.getByLabelText('Street')).toHaveAccessibleDescription(
      'Approximate only. Shown publicly.',
    );
  });
});

function Description({ limit }: { limit: number }) {
  const [value, setValue] = useState('');
  return (
    <TextArea
      label="Description"
      hint="At least 10 characters."
      countLimit={limit}
      value={value}
      onChange={(event) => setValue(event.target.value)}
    />
  );
}

describe('TextArea', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('counts characters as you type, and says when there are too many', () => {
    // Only the component's own timer is faked; React's scheduler keeps running.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    render(<Description limit={12} />);

    const textarea = screen.getByRole('textbox', { name: 'Description' });
    expect(textarea).toHaveAccessibleDescription('At least 10 characters.');
    expect(screen.getByText('0 of 12 characters')).toBeVisible();
    // Nothing is announced before any typing.
    expect(screen.getByRole('status')).toHaveTextContent('');

    fireEvent.change(textarea, { target: { value: 'Sunny room' } });
    expect(screen.getByText('10 of 12 characters')).toBeVisible();
    // Screen readers hear the count once typing pauses, not on every key.
    act(() => {
      vi.advanceTimersByTime(900);
    });
    expect(screen.getByRole('status')).toHaveTextContent('');
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(screen.getByRole('status')).toHaveTextContent('10 of 12 characters');

    fireEvent.change(textarea, { target: { value: 'Sunny room to let' } });
    expect(screen.getByText('5 characters too many')).toBeVisible();
    // Typing past the limit isn't blocked: the form's validation reports it.
    expect(textarea).toHaveValue('Sunny room to let');
  });
});

describe('SelectField', () => {
  it('offers a blank first choice and reports problems like the other fields', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn<(value: string) => void>();
    render(
      <SelectField
        label="Laundry"
        placeholder="Choose…"
        error="Choose where tenants can do laundry"
        defaultValue=""
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="IN_UNIT">In-suite</option>
        <option value="NONE">None</option>
      </SelectField>,
    );

    const select = screen.getByRole('combobox', { name: 'Laundry' });
    expect(select).toHaveDisplayValue('Choose…');
    expect(select).toHaveAttribute('aria-invalid', 'true');
    expect(select).toHaveAccessibleDescription('Error: Choose where tenants can do laundry');

    await user.selectOptions(select, 'In-suite');
    expect(onChange).toHaveBeenCalledWith('IN_UNIT');
  });
});

describe('CheckboxField', () => {
  it('toggles from its label and carries its hint', async () => {
    const user = userEvent.setup();
    render(<CheckboxField label="Utilities included" hint="Heat, hydro and water." />);

    const box = screen.getByRole('checkbox', { name: 'Utilities included' });
    expect(box).toHaveAccessibleDescription('Heat, hydro and water.');
    await user.click(screen.getByText('Utilities included'));
    expect(box).toBeChecked();
  });
});
