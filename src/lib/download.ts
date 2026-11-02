/**
 * Save generated text as a file. A Blob + temporary link works in both the
 * browser and the desktop webview (WebView2 hands it to the normal download flow).
 */
export function downloadText(fileName: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
