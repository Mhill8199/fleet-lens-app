import * as Print from 'expo-print';

export async function printHtmlSummary(html: string): Promise<void> {
  await Print.printAsync({ html });
}
