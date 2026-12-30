import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import PillNav from '@/components/ui/pill-nav';

describe('PillNav', () => {
  it('defaults highlight color to WattWise neon lime (#CDF22B)', () => {
    render(
      <PillNav
        ariaLabel="Test navigation"
        items={[
          { label: 'About', id: 'about' },
          { label: 'Engine', id: 'engine' },
        ]}
        collapse="never"
        intro={false}
      />
    );

    const nav = screen.getByRole('navigation', { name: 'Test navigation' });
    expect(nav.style.getPropertyValue('--pn-pill')).toBe('#CDF22B');
    expect(nav.style.getPropertyValue('--pn-dot')).toBe('#CDF22B');
    expect(nav.style.getPropertyValue('--pn-pill-ink')).toBe('#121016');
  });

  it('updates active item and fires onItemClick when clicked', () => {
    const onItemClick = vi.fn();

    render(
      <PillNav
        ariaLabel="Section navigation"
        items={[
          { label: 'About', id: 'about' },
          { label: 'Engine', id: 'engine' },
          { label: 'Matrix', id: 'matrix' },
        ]}
        onItemClick={onItemClick}
        highlightColor="#CDF22B"
        highlightTextColor="#08090B"
        collapse="never"
        intro={false}
      />
    );

    const aboutBtn = screen.getByRole('button', { name: 'About' });
    const engineBtn = screen.getByRole('button', { name: 'Engine' });

    expect(aboutBtn.getAttribute('aria-current')).toBe('page');
    expect(engineBtn.getAttribute('aria-current')).toBeNull();

    fireEvent.click(engineBtn);

    expect(onItemClick).toHaveBeenCalledTimes(1);
    expect(onItemClick.mock.calls[0]?.[0]).toMatchObject({
      label: 'Engine',
      id: 'engine',
    });
    expect(onItemClick.mock.calls[0]?.[1]).toBe(1);
    expect(engineBtn.getAttribute('aria-current')).toBe('page');
    expect(aboutBtn.getAttribute('aria-current')).toBeNull();
  });

  it('opens and closes the collapsed menu panel', () => {
    const onMenuToggle = vi.fn();

    render(
      <PillNav
        ariaLabel="Mobile navigation"
        items={[
          { label: 'About', href: '#about' },
          { label: 'Engine', href: '#engine' },
        ]}
        collapse="always"
        onMenuToggle={onMenuToggle}
        intro={false}
      />
    );

    const toggle = screen.getByRole('button', { name: 'Open menu' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(toggle);

    expect(onMenuToggle).toHaveBeenCalledWith(true);
    expect(
      screen.getByRole('button', { name: 'Close menu' }).getAttribute('aria-expanded')
    ).toBe('true');
    expect(screen.getByRole('link', { name: 'About' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Engine' })).toBeTruthy();
  });

  it('supports vertical sidebar orientation with active pill highlight', () => {
    render(
      <PillNav
        ariaLabel="Sidebar navigation"
        orientation="vertical"
        items={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Bills', href: '/bills' },
        ]}
        activeHref="/bills"
        hoverEffect="fill"
        indicator="pill"
        highlightColor="#CDF22B"
        highlightTextColor="#08090B"
        collapse="never"
        intro={false}
      />
    );

    const nav = screen.getByRole('navigation', { name: 'Sidebar navigation' });
    expect(nav.getAttribute('data-orientation')).toBe('vertical');
    expect(nav.style.getPropertyValue('--pn-pill')).toBe('#CDF22B');
    expect(nav.style.getPropertyValue('--pn-pill-ink')).toBe('#08090B');

    const billsLink = screen.getByRole('link', { name: 'Bills' });
    expect(billsLink.getAttribute('aria-current')).toBe('page');
    expect(billsLink.closest('li')?.hasAttribute('data-on')).toBe(true);
  });
});
