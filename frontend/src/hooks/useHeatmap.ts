import { useQuery } from '@tanstack/react-query';
import { fetchHeatmap } from '../api/endpoints';
import type { PlanResponse } from '../types/api';

export const HEATMAP_HOURS = 48;

/** Loads after the plan so routes appear immediately; keyed per plan and cached. */
export function useHeatmap(plan: PlanResponse | undefined) {
  return useQuery({
    queryKey: ['heatmap', plan?.id],
    enabled: Boolean(plan),
    staleTime: 10 * 60_000,
    retry: 1,
    queryFn: ({ signal }) =>
      fetchHeatmap(
        {
          polylines: (plan as PlanResponse).routes.map((r) => r.polyline),
          departure_time: (plan as PlanResponse).request.departure_time,
          hours: HEATMAP_HOURS,
        },
        signal,
      ),
  });
}
