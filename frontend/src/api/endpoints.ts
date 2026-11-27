import type {
  GeocodeResponse,
  HeatmapRequestBody,
  HeatmapResponse,
  Place,
  PlanRequestBody,
  PlanResponse,
} from '../types/api';
import { request } from './client';

export const searchPlaces = async (q: string, signal?: AbortSignal): Promise<Place[]> =>
  (await request<GeocodeResponse>(`/api/geocode?q=${encodeURIComponent(q)}`, { signal })).results;

export const planTrip = (body: PlanRequestBody, signal?: AbortSignal): Promise<PlanResponse> =>
  request<PlanResponse>('/api/plan', { method: 'POST', body: JSON.stringify(body), signal });

export const fetchHeatmap = (body: HeatmapRequestBody, signal?: AbortSignal): Promise<HeatmapResponse> =>
  request<HeatmapResponse>('/api/heatmap', { method: 'POST', body: JSON.stringify(body), signal });
