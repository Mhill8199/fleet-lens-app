import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';

export async function saveAndShareTextFile(input: {
  filename: string;
  contents: string;
  mimeType: string;
  dialogTitle: string;
}): Promise<void> {
  const file = new File(Paths.cache, input.filename);
  file.create({ overwrite: true });
  await file.write(input.contents);

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('Sharing is not available on this device.');
  }

  await Sharing.shareAsync(file.uri, {
    mimeType: input.mimeType,
    dialogTitle: input.dialogTitle,
    UTI: input.mimeType === 'text/csv' ? 'public.comma-separated-values-text' : 'public.json',
  });
}

export async function pickBackupJsonText(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || !result.assets?.[0]) return null;

  const file = new File(result.assets[0].uri);
  return file.text();
}
