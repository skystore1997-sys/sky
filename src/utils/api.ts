import {ApiError, dispatchApiRequest} from '../services/treasuryStore.ts';

export {ApiError};

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
  } = {},
): Promise<T> {
  return dispatchApiRequest<T>(path, options);
}
