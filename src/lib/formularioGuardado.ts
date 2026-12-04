// Formulário público aberto antes de uma atualização do sistema: ao enviar, a ação antiga não existe mais no servidor
// (UnrecognizedActionError). Para a pessoa não perder o que digitou, as respostas ficam guardadas neste aparelho
// (sessionStorage, só nesta aba) e voltam preenchidas depois de recarregar. Apagadas assim que restauradas.

type Entrada = [string, string];

export function guardarFormulario(chave: string, form: HTMLFormElement) {
  try {
    const entradas: Entrada[] = [];
    new FormData(form).forEach((v, k) => {
      if (typeof v === "string") entradas.push([k, v]);
    });
    sessionStorage.setItem(chave, JSON.stringify(entradas));
  } catch {
    /* sem armazenamento (modo privado): a pessoa preenche de novo */
  }
}

export function lerFormularioGuardado(chave: string): Entrada[] | null {
  try {
    const bruto = sessionStorage.getItem(chave);
    if (!bruto) return null;
    const v: unknown = JSON.parse(bruto);
    return Array.isArray(v) ? (v as Entrada[]).filter((e) => Array.isArray(e) && typeof e[0] === "string" && typeof e[1] === "string") : null;
  } catch {
    return null;
  }
}

export function apagarFormularioGuardado(chave: string) {
  try {
    sessionStorage.removeItem(chave);
  } catch {
    /* nada */
  }
}

// devolve os valores aos campos com o mesmo nome (texto, data, número, rádio e caixa de marcar)
export function preencherFormulario(form: HTMLFormElement, entradas: Entrada[]) {
  const porNome = new Map<string, string[]>();
  for (const [k, v] of entradas) porNome.set(k, [...(porNome.get(k) ?? []), v]);
  for (const el of Array.from(form.elements)) {
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) || !el.name) continue;
    const valores = porNome.get(el.name);
    if (!valores) continue;
    if (el instanceof HTMLInputElement && (el.type === "radio" || el.type === "checkbox")) el.checked = valores.includes(el.value);
    else if (!(el instanceof HTMLInputElement && el.type === "hidden")) el.value = valores[0];
  }
}
