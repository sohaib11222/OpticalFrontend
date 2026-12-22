export type ResourceRequest = { path: string; revision: number; refreshToken?: number; loader?: unknown };
export type ResourceResult<T> = ResourceRequest & { data: T | null; error: string; settled: boolean };

export function resourceView<T>(path: string | null, revision: number, refreshToken: number | undefined,
  loader: unknown, current: ResourceResult<T> | null) {
  if (path === null || current?.path !== path)
    return { data: null, error: "", loading: path !== null };
  const settled = current.settled && current.revision === revision
    && current.refreshToken === refreshToken && current.loader === loader;
  return { data: current.data, error: settled ? current.error : "", loading: !settled };
}
