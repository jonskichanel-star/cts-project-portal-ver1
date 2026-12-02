import { handleAnalyzePoPdfRequest } from '../../server/poPdfAnalyzer';

export default async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') {
    return Response.json({ error: 'Method not allowed.' }, { status: 405 });
  }

  let body: { pdfBase64?: unknown; fileName?: unknown; knownVendors?: unknown } | null = null;
  try {
    body = (await req.json()) as {
      pdfBase64?: unknown;
      fileName?: unknown;
      knownVendors?: unknown;
    };
  } catch {
    return Response.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const result = await handleAnalyzePoPdfRequest(body);
  return Response.json(result.body, { status: result.status });
};
