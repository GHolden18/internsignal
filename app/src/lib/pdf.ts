import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';

const NOT_PDF = 'Upload a PDF under 4 MB. In Word or Google Docs, save it as a PDF first.';

/** Pick a résumé. null if they closed the picker. The server takes it as base64 and doesn't keep the file. */
export async function pickPdf(): Promise<string | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
  if (r.canceled) return null;
  const a = r.assets[0];
  if ((a.size ?? 0) > 4e6) { drop(a); throw new Error(NOT_PDF); }
  let data: string;
  try { data = a.base64 ? a.base64.replace(/^data:[^,]*,/, '') : await new File(a.uri).base64(); } catch { throw new Error("We couldn't open that file. Try again."); } finally { drop(a); }
  if (!data.startsWith('JVBER') || data.length > 4e6 * 1.37) throw new Error(NOT_PDF); // JVBER = "%PDF"
  return data;
}
/** The picker leaves a copy in the app's cache: don't keep a résumé lying around. */
function drop(a: DocumentPicker.DocumentPickerAsset) { if (!a.base64 && a.uri.startsWith('file:')) try { new File(a.uri).delete(); } catch {} }
