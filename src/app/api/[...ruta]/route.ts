// Puente entre la página y la API de Python: /api/predecir llega a API_URL/predecir.
// Así el navegador solo habla con la página y no hace falta configurar CORS.

// La API gratis de Render tarda cerca de un minuto en despertar.
export const maxDuration = 120;
const ESPERA_MS = 100_000;

async function reenviar(request: Request, { params }: RouteContext<"/api/[...ruta]">) {
  const { ruta } = await params;
  const base = process.env.API_URL || "http://127.0.0.1:8000";
  const destino = new URL(ruta.map(encodeURIComponent).join("/"), `${base.replace(/\/+$/, "")}/`);
  destino.search = new URL(request.url).search;

  try {
    const respuesta = await fetch(destino, {
      method: request.method,
      headers: { "content-type": request.headers.get("content-type") ?? "application/json" },
      body: request.method === "GET" ? undefined : await request.text(),
      cache: "no-store",
      signal: AbortSignal.timeout(ESPERA_MS),
    });
    return new Response(respuesta.body, {
      status: respuesta.status,
      headers: {
        "content-type": respuesta.headers.get("content-type") ?? "application/json",
        // El agente manda "no-transform" para que sus pasos lleguen uno por uno.
        "cache-control": respuesta.headers.get("cache-control") ?? "no-store",
      },
    });
  } catch (error) {
    console.error("La API no respondió:", error);
    return Response.json({ detail: "La API no respondió. Intenta de nuevo en un minuto." }, { status: 503 });
  }
}

export { reenviar as GET, reenviar as POST, reenviar as DELETE };
