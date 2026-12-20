// Android/iOS: grava o arquivo no cache do app e abre a janela de compartilhar
// (salvar no Drive, mandar por WhatsApp/e-mail, abrir no Excel...).
// No navegador quem é usado é exportFile.web.ts (download direto).
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export async function saveTextFile(fileName: string, content: string, mimeType = 'text/csv'): Promise<void> {
  const file = new File(Paths.cache, fileName);
  file.create({ overwrite: true });
  await file.write(content);
  if (!(await Sharing.isAvailableAsync())) throw new Error('Este aparelho não permite compartilhar arquivos.');
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: fileName, UTI: 'public.comma-separated-values-text' });
}
