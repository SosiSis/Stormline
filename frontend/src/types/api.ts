/** API contract — mirrors backend/routing/presenters.py */

export type RiskLevelKey = 'low' | 'moderate' | 'high' | 'severe' | 'no_travel';
export type IntervalMiles = 10 | 25 | 50;

export interface Place {
  label: string;
  lat: number;
  lon: number;
}

export interface PlanRequestBody {
  origin: Place;
  destination: Place;
  departure_time: string; // ISO-8601
  load_weight_lb: number;
  interval_miles: IntervalMiles;
}

export interface Checkpoint {
  index: number;
  distance_mi: number;
  lat: number;
  lon: number;
  eta: string;
  wind_mph: number;
  rain_in_hr: number;
  snow_in_hr: number;
  risk: RiskLevelKey;
  risk_label: string;
  reasons: string[];
  forecast_clamped: boolean;
}

export interface RiskSegment {
  start_mi: number;
  end_mi: number;
  risk: RiskLevelKey;
}

export interface RouteRisk {
  max_level: RiskLevelKey;
  avg_score: number; // 0-4
  miles_by_level: Record<RiskLevelKey, number>;
  blocked: boolean;
}

export interface RouteResult {
  id: string;
  label: string;
  tags: string[];
  distance_mi: number;
  duration_s: number;
  departure_time: string;
  arrival_time: string;
  polyline: string;
  risk: RouteRisk;
  segments: RiskSegment[];
  checkpoints: Checkpoint[];
}

export interface PlanResponse {
  id: string;
  request: { departure_time: string; load_weight_lb: number; interval_miles: IntervalMiles };
  recommended_route_id: string;
  recommendation: { route_id: string; reasons: string[]; warnings: string[] };
  routes: RouteResult[];
}

export interface HeatmapRequestBody {
  polylines: string[];
  departure_time: string;
  hours: number;
}

export interface HeatPoint {
  lat: number;
  lon: number;
  /** intensity 0-100 for each hour offset from `start` */
  v: number[];
}

export interface HeatmapResponse {
  start: string;
  hours: number;
  points: HeatPoint[];
}

export interface GeocodeResponse {
  results: Place[];
}
