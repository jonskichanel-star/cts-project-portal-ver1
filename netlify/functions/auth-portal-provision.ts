import { handlePortalProvisionRequest } from '../../server/portalAuth';

export default async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') {
    return Response.json(
      { error: 'Method not allowed.' },
      { status: 405, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const result = await handlePortalProvisionRequest(req.headers.get('authorization'));
  return Response.json(result.body, {
    status: result.status,
    headers: { 'Cache-Control': 'no-store' }
  });
};
