// Counting words. A word is anything between spaces with a letter or a number in it.
export const countWords = (text: string) => text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
export const replyWords = 150; // The most in the reply to the sales manager.
export const twistWords = 100;
