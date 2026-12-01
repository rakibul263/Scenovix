export interface ApiResponse<TData = unknown> {
  success: boolean;
  data?: TData;
  message?: string;
  timestamp?: string;
}

export interface ApiErrorResponse {
  success: false;
  statusCode: number;
  error: string;
  message: string | string[];
  path: string;
  timestamp: string;
}

export interface HealthCheckResponse {
  success: boolean;
  service: string;
  status: 'healthy' | 'degraded' | 'unhealthy';
  environment?: string;
  timestamp?: string;
}
