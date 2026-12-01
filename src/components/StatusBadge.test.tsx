import { render } from '@testing-library/react-native';

import { StatusBadge } from './StatusBadge';

describe('<StatusBadge />', () => {
  it('selalu menampilkan label teks', async () => {
    const { getByText } = await render(<StatusBadge label="Berlangsung" tone="success" />);
    expect(getByText('Berlangsung')).toBeTruthy();
  });

  it('memakai primary, bukan onPrimarySoft, untuk teks tone primary', async () => {
    const { getByText } = await render(<StatusBadge label="Terjadwal" tone="primary" />);
    expect(getByText('Terjadwal')).toHaveStyle({ color: '#204CAC' });
  });
});
