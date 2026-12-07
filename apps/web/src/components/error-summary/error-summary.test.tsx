import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { ChoiceList } from '../choice-list/choice-list';
import { TextField } from '../field/field';
import { ErrorSummary } from './error-summary';

function Form({ attempt }: { attempt: number }) {
  return (
    <>
      <ErrorSummary
        focusKey={attempt}
        items={[
          { message: 'Enter a title', target: 'title' },
          { message: 'Choose a size', target: 'size' },
          { message: 'Couldn’t reach the server.' },
        ]}
      />
      <TextField id="title" label="Title" error="Enter a title" />
      <div id="size">
        <ChoiceList
          legend="Size"
          name="size"
          choices={[
            { value: 'S', label: 'Small' },
            { value: 'L', label: 'Large' },
          ]}
          value="L"
          onChange={() => undefined}
        />
      </div>
    </>
  );
}

describe('ErrorSummary', () => {
  it('takes focus and links each problem to its field', async () => {
    const user = userEvent.setup();
    render(<Form attempt={1} />);

    const summary = screen.getByRole('alert', { name: 'There’s a problem' });
    expect(summary).toHaveFocus();
    expect(within(summary).getByRole('heading', { level: 2 })).toHaveTextContent(
      'There’s a problem',
    );
    // Form-wide problems are listed, but there is nowhere to go.
    expect(
      within(summary)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Enter a title', 'Choose a size', 'Couldn’t reach the server.']);
    expect(within(summary).getAllByRole('link')).toHaveLength(2);

    await user.click(within(summary).getByRole('link', { name: 'Enter a title' }));
    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveFocus();

    // A group's link goes to its chosen option.
    await user.click(within(summary).getByRole('link', { name: 'Choose a size' }));
    expect(screen.getByRole('radio', { name: 'Large' })).toHaveFocus();
  });

  it('takes focus again on the next failed attempt', () => {
    const { rerender } = render(<Form attempt={1} />);
    screen.getByRole('textbox', { name: 'Title' }).focus();

    rerender(<Form attempt={2} />);
    expect(screen.getByRole('alert', { name: 'There’s a problem' })).toHaveFocus();
  });
});
