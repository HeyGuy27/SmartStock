// Shared config for calling the AI forecast service. AI_SHARED_SECRET is only
// needed when the AI service is reachable over a public URL (e.g. the Render
// demo, where free web services can't use private networking); locally and in
// Docker Compose the service is internal-only and the secret can stay unset.
export const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';

export function aiHeaders(extra = {}) {
  const secret = process.env.AI_SHARED_SECRET;
  return {
    ...extra,
    ...(secret ? { 'X-AI-Secret': secret } : {}),
  };
}
