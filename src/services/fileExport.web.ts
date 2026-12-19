export async function saveAndShareTextFile(input: {
  filename: string;
  contents: string;
  mimeType: string;
  dialogTitle: string;
}): Promise<void> {
  if (typeof document === 'undefined') {
    throw new Error('Browser download is not available.');
  }

  const blob = new Blob([input.contents], { type: `${input.mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = input.filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export async function pickBackupJsonText(): Promise<string | null> {
  if (typeof document === 'undefined') {
    throw new Error('File picker is not available.');
  }

  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json,text/plain';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      file
        .text()
        .then((text) => resolve(text))
        .catch((error: unknown) => reject(error));
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}
