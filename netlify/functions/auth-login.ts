import { handlePortalLogin } from '../../server/portalAuth';

export default async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') {
    return Response.json(
      { error: 'Method not allowed.' },
      { status: 405, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let body: { username?: unknown; password?: unknown; keepSignedIn?: unknown } | null = null;
  try {
    body = (await req.json()) as {
      username?: unknown;
      password?: unknown;
      keepSignedIn?: unknown;
    };
  } catch {
    return Response.json(
      { error: 'Invalid JSON request body.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const forwarded = req.headers.get('x-forwarded-for');
  const ipKey =
    req.headers.get('x-nf-client-connection-ip') ||
    (forwarded ? forwarded.split(',')[0].trim() : '') ||
    'unknown';

  const result = handlePortalLogin(body, ipKey);
  return Response.json(result.body, {
    status: result.status,
    headers: { 'Cache-Control': 'no-store' }
  });
};
