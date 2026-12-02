export default async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') {
    return Response.json(
      { error: 'Method not allowed.' },
      { status: 405, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return Response.json(
    { ok: true },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
};
