import { fireEvent, render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Avatar } from './Avatar';

it('shows the photo, and initials when there is none or it fails to load', () => {
  const { container, rerender } = render(<Avatar person={{ name: 'Bilal Khan', photoUrl: 'p.png' }} />);
  const img = container.querySelector('img')!;
  expect(img).toHaveAttribute('src', 'p.png');
  fireEvent.error(img);
  expect(container.querySelector('img')).toBeNull();
  expect(container).toHaveTextContent('BK');
  rerender(<Avatar person={{ name: 'Bilal Khan', photoUrl: 'q.png' }} />);
  expect(container.querySelector('img')).toHaveAttribute('src', 'q.png');
  rerender(<Avatar person={{ name: 'Bilal Khan' }} />);
  expect(container).toHaveTextContent('BK');
});
