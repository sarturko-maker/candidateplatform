// Counting words. A word is anything between spaces with a letter or a number in it.
export const countWords = (text: string) => text.match(/\S*[\p{L}\p{N}]\S*/gu)?.length ?? 0;
export const replyWords = 150; // The most in the reply to the sales manager.
export const twistWords = 100;
