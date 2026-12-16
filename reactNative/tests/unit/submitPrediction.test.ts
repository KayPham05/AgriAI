import { submitPrediction } from '@/features/diagnosis/submitPrediction';

it.each([
  [422, { code: 'UNSUPPORTED_SPECIES' }, 'unsupported-species'],
  [422, { code: 'OTHER_ERROR' }, 'service'],
  [503, { code: 'UNSUPPORTED_SPECIES' }, 'service'],
])('maps HTTP %i with %j to %s', async (status, body, reason) => {
  const result = await submitPrediction({
    uri: 'file:///leaf.jpg',
    fileName: 'leaf.jpg',
    mimeType: 'image/jpeg',
    isAuthenticated: false,
    readToken: async () => null,
    request: async () => ({ status, json: async () => body }),
    apiOrigin: 'https://api.example.test',
  });
  expect(result).toEqual({ kind: 'error', reason });
});
