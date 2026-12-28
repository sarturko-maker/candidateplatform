// Which name on the list to show, from "?name=2" in the address.
export const whichName = (typed: unknown) => (typeof typed === 'string' && /^[1-9]\d{0,3}$/.test(typed) ? Number(typed) : 1);
