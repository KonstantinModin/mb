import axios from 'axios';
import type { ApiFailure } from '@/types/api';

export const apiErrorDetails = (error: unknown) => {
  return axios.isAxiosError<ApiFailure>(error) ? error.response?.data?.error : undefined;
};

export const errorMessage = (error: unknown, fallback: string) => {
  return apiErrorDetails(error)?.message ?? fallback;
};
