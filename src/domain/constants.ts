/** Number of resampled points M. Must be a power of two (radix-2 FFT). */
export const SAMPLE_COUNT = 1024;

/** DC and the Nyquist bin are excluded, so both modes offer M - 2 epicycles. */
export const MAX_EPICYCLES = SAMPLE_COUNT - 2;

/** Duration of one full loop at speed = 1. */
export const LOOP_SECONDS = 12;

/** Number of points of the reconstructed trail curve (zero-padded inverse FFT). */
export const TRAIL_RESOLUTION = SAMPLE_COUNT * 4;

/** Fraction of the loop drawn as the bright "comet" head behind the pen. */
export const COMET_FRACTION = 0.08;

export const TAU = Math.PI * 2;
