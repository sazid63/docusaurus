/**
 * Copyright (c) Facebook, Inc. and its affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {useEffect, useState, type ReactNode} from 'react';
import {Route} from 'react-router-dom';
import ClientLifecyclesDispatcher, {
  dispatchLifecycleAction,
} from './ClientLifecyclesDispatcher';
import preload from './preload';
import type {Location} from 'history';

type Props = {
  readonly location: Location;
  readonly children: ReactNode;
};

type LocationState = {
  readonly currentLocation: Location;
  readonly previousLocation: Location | null;
};

export default function PendingNavigation({
  location,
  children,
}: Props): ReactNode {
  const [initialLocation] = useState(location);
  const [{currentLocation, previousLocation}, setLocationState] =
    useState<LocationState>({
      currentLocation: location,
      previousLocation: null,
    });

  useEffect(() => {
    return dispatchLifecycleAction('onRouteUpdate', {
      previousLocation: null,
      location: initialLocation,
    });
  }, [initialLocation]);

  useEffect(() => {
    if (location === currentLocation) {
      return undefined;
    }

    let cancelled = false;
    let cleanedUp = false;

    const cleanup = dispatchLifecycleAction('onRouteUpdate', {
      previousLocation: currentLocation,
      location,
    });

    const runCleanup = () => {
      if (!cleanedUp) {
        cleanedUp = true;
        cleanup();
      }
    };

    // Load data while the old screen remains. Force preload instead of using
    // `window.docusaurus`, because we want to avoid loading screen even when
    // user is on saveData
    preload(location.pathname)
      .then(() => {
        if (cancelled) {
          return;
        }
        runCleanup();
        setLocationState({
          currentLocation: location,
          previousLocation: currentLocation,
        });
      })
      .catch((e: unknown) => {
        if (cancelled) {
          return;
        }
        console.warn(e);
        // If chunk loading failed, it could be because the path to a chunk
        // no longer exists due to a new deployment. Force refresh the page
        // instead of just not navigating.
        window.location.reload();
      });

    return () => {
      cancelled = true;
      runCleanup();
    };
  }, [location, currentLocation]);

  // Use a controlled <Route> to trick all descendants into rendering the old
  // location while the next route is preloading.
  return (
    <ClientLifecyclesDispatcher
      previousLocation={previousLocation}
      location={currentLocation}>
      <Route location={currentLocation} render={() => children} />
    </ClientLifecyclesDispatcher>
  );
}
