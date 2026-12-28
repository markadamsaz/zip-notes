// Zip Notes does not track anyone. Meetily's code still calls these, so every call does nothing:
// nothing is stored and nothing is sent. The tracking library and its key are gone from the app too.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const Analytics: Record<string, (...args: any[]) => Promise<any>> = new Proxy({}, { get: () => async () => undefined });
export default Analytics;
