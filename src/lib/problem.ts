export class Problem extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'Problem';
  }
}
export function publicError(e: unknown) {
  return e instanceof Problem
    ? e
    : new Problem(500, 'The analysis could not finish. Check the local data configuration and try again.');
}
