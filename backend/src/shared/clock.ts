/** Source of the current time. Injected so that expiration rules can be tested without waiting. */
export type Clock = () => Date;

export const systemClock: Clock = () => new Date();
