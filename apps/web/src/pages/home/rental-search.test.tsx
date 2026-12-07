import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EMPTY_FILTERS } from '@wr/shared';
import { expect, it } from 'vitest';
import { reply, stubApi } from '../../test/api';
import { renderRoute } from '../../test/render';

it('sends explicit filters without the original query when a renter removes a constraint', async () => {
  const api = stubApi({
    SearchRentals: reply.data({
      search: { notice: null, filters: { ...EMPTY_FILTERS, maxRentCents: 100000 }, hits: [] },
    }),
  });
  const user = userEvent.setup();
  renderRoute('/?q=under+1000');
  await user.click(await screen.findByRole('button', { name: 'Remove Up to $1,000' }));
  await waitFor(() => expect(api.calls('SearchRentals').at(-1)).toEqual({ filters: {} }));
});
