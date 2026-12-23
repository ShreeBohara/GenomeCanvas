// What every package's unit tests share. Vitest allows a test five seconds, and on a
// busy computer a sound one, which checks an index against a plain scan of every
// point, took over eleven. The limit is only there to end a test that never would.
export const limits = { testTimeout: 60_000, hookTimeout: 60_000 };
