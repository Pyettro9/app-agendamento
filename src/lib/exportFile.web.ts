// Navegador: baixa o arquivo direto (sem módulos nativos).
export async function saveTextFile(fileName: string, content: string, mimeType = 'text/csv'): Promise<void> {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
