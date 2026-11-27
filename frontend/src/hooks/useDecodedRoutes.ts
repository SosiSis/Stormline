import { useMemo } from 'react';
import { cumulativeMiles } from '../lib/geo';
import { decodePolyline, type LatLng } from '../lib/polyline';
import { buildColoredPaths, type ColoredPath } from '../lib/segments';
import type { PlanResponse, RouteResult } from '../types/api';

export interface DecodedRoute {
  route: RouteResult;
  path: LatLng[];
  colored: ColoredPath[];
}

/** Decode geometry once per plan (paths can hold 10k+ vertices). */
export function useDecodedRoutes(plan: PlanResponse | undefined): DecodedRoute[] {
  return useMemo(
    () =>
      (plan?.routes ?? []).map((route) => {
        const path = decodePolyline(route.polyline);
        return { route, path, colored: buildColoredPaths(path, cumulativeMiles(path), route.segments) };
      }),
    [plan],
  );
}
