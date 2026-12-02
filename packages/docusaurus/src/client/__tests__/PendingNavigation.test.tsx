/**
 * Copyright (c) Facebook, Inc. and its affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

import {describe, expect, it, vi} from 'vitest';
import {StrictMode, type ReactNode} from 'react';
import {MemoryRouter} from 'react-router-dom';
import {act, render} from '@testing-library/react';
import PendingNavigation from '../PendingNavigation';
import type {Location} from 'history';

const mocks = vi.hoisted(() => ({
  dispatchLifecycleAction: vi.fn(),
  preload: vi.fn(),
}));

vi.mock('../ClientLifecyclesDispatcher', () => ({
  default: ({children}: {children: ReactNode}) => children,
  dispatchLifecycleAction: mocks.dispatchLifecycleAction,
}));

vi.mock('../preload', () => ({
  default: mocks.preload,
}));

function makeLocation(pathname: string): Location {
  return {
    pathname,
    search: '',
    hash: '',
    state: undefined,
    key: pathname,
  };
}

describe('PendingNavigation', () => {
  it('cleans up onRouteUpdate timers under StrictMode navigation', async () => {
    const cleanups: Array<ReturnType<typeof vi.fn>> = [];
    mocks.dispatchLifecycleAction.mockImplementation((action: string) => {
      if (action === 'onRouteUpdate') {
        const cleanup = vi.fn();
        cleanups.push(cleanup);
        return cleanup;
      }
      return vi.fn();
    });

    let resolvePreload!: () => void;
    mocks.preload.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolvePreload = resolve;
        }),
    );

    const initialLocation = makeLocation('/a');
    const nextLocation = makeLocation('/b');

    const {rerender, unmount} = render(
      <StrictMode>
        <MemoryRouter>
          <PendingNavigation location={initialLocation}>
            <div>page</div>
          </PendingNavigation>
        </MemoryRouter>
      </StrictMode>,
    );

    rerender(
      <StrictMode>
        <MemoryRouter>
          <PendingNavigation location={nextLocation}>
            <div>page</div>
          </PendingNavigation>
        </MemoryRouter>
      </StrictMode>,
    );

    await act(async () => {
      resolvePreload();
    });

    unmount();

    expect(mocks.preload).toHaveBeenCalledWith('/b');
    expect(cleanups.length).toBeGreaterThan(0);
    for (const cleanup of cleanups) {
      expect(cleanup).toHaveBeenCalledTimes(1);
    }
  });
});
