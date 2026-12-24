/** What's typed in a username box, as it would be saved. */
export const cleanName = (typed: string) => typed.trim().replace(/^@/, "");

/** The same rule as the database: 3 to 24 letters, numbers or underscores. */
export const validName = (name: string) => /^[A-Za-z0-9_]{3,24}$/.test(name);

/** Not finished yet rather than wrong: nothing to mark until there are three characters. */
export const unfinishedName = (name: string) => /^[A-Za-z0-9_]{0,2}$/.test(name);
