"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Endereços antigos com âncora (/configuracoes#alta-disponibilidade, de links e anotações de antes das abas):
// abre a aba certa. #onedrive fica na aba Backup, que já é a primeira.
export default function AbaPeloEnderecoAntigo({ abas }: { abas: readonly string[] }) {
  const router = useRouter();
  useEffect(() => {
    const ancora = decodeURIComponent(window.location.hash.slice(1));
    if (ancora && ancora !== "backup" && abas.includes(ancora)) router.replace(`/configuracoes?aba=${ancora}`);
  }, [abas, router]);
  return null;
}
