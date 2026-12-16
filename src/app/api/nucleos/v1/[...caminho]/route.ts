import { responderNucleos } from "@/lib/nucleosApi";

// API do app dos núcleos (ver src/lib/nucleosApi.ts). Sem sessão: entra com a chave NUCLEOS_API_CHAVE.
type Ctx = { params: Promise<{ caminho: string[] }> };

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: Ctx) {
  return responderNucleos(req, (await params).caminho);
}

export async function POST(req: Request, { params }: Ctx) {
  return responderNucleos(req, (await params).caminho);
}
