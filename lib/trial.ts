// Where the editor trial keeps each contract. A trial is known only by the long
// random number in its address, because sign-in comes in chunk 3.
export const trialAuthor = '1042';
export const wordType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export const isTrialId = (id: string) =>
  /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id);
export const trialFile = (id: string) => `trial/${id}/contract.docx`;

// Reads the Word file sent with a request, and refuses anything that isn't one.
export async function sentContract(request: Request) {
  const limit = 1024 * 1024;
  if (Number(request.headers.get('content-length')) > limit) return null;
  const bytes = new Uint8Array(await request.arrayBuffer());
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b; // A Word file is a zip.
  return isZip && bytes.length <= limit ? bytes : null;
}
