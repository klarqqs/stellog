import type { DialogRenderProps } from '@umami/react-zen';
import type { ReactNode } from 'react';
import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { MobileNav } from './MobileNav';

const mockUseNavigation = vi.fn();

vi.mock('@/components/hooks', async importOriginal => {
  const actual = await importOriginal<typeof import('@/components/hooks')>();
  return { ...actual, useNavigation: () => mockUseNavigation() };
});

vi.mock('@/components/input/MobileMenuButton', () => ({
  MobileMenuButton: ({ children }: { children: (props: DialogRenderProps) => ReactNode }) => (
    <div>{children({ close: () => null })}</div>
  ),
}));

vi.mock('@/components/input/UserButton', () => ({
  UserButton: () => null,
}));

beforeEach(() => {
  mockUseNavigation.mockReturnValue({
    pathname: '/',
    websiteId: undefined,
    teamId: undefined,
    renderUrl: (path: string) => path,
  });
});

test('shows the overview link outside a team', () => {
  render(<MobileNav />);

  expect(screen.getByRole('link', { name: 'Overview' })).toHaveAttribute('href', '/overview');
});

test('opens the project overview inside a project', () => {
  const projectId = '11111111-1111-4111-8111-111111111111';
  mockUseNavigation.mockReturnValue({
    pathname: `/projects/${projectId}`,
    websiteId: undefined,
    teamId: undefined,
    query: {},
    renderUrl: (path: string) => path,
  });

  render(<MobileNav />);

  expect(screen.getByRole('button', { name: 'Overview' })).toHaveAttribute(
    'href',
    `/projects/${projectId}`,
  );
  expect(screen.queryByRole('link', { name: 'Projects' })).not.toBeInTheDocument();
});
