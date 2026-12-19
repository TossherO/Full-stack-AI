export function accept(latest: number, incoming: number, stopped: boolean): boolean {
  return !stopped && latest === incoming;
}
