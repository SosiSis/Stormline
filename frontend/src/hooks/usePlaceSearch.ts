import { useQuery } from '@tanstack/react-query';
import { searchPlaces } from '../api/endpoints';
import { useDebouncedValue } from './useDebouncedValue';

export function usePlaceSearch(query: string, enabled: boolean) {
  const q = useDebouncedValue(query.trim(), 300);
  return useQuery({
    queryKey: ['places', q],
    queryFn: ({ signal }) => searchPlaces(q, signal),
    enabled: enabled && q.length >= 2,
    staleTime: 5 * 60_000,
    retry: 1,
  });
}
