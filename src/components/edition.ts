/** Defined at bundle time only for the static site. */
declare const STATIC_SAMPLE: boolean;
export const preview = typeof STATIC_SAMPLE !== 'undefined' && STATIC_SAMPLE;
