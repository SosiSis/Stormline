import { useMutation } from '@tanstack/react-query';
import { planTrip } from '../api/endpoints';
import type { PlanRequestBody } from '../types/api';

export const usePlanTrip = () =>
  useMutation({ mutationFn: (body: PlanRequestBody) => planTrip(body), retry: false });
