/**
 * Extracts plain text paragraphs from a .docx (OOXML ZIP) ArrayBuffer
 * using the browser's built-in DecompressionStream API.
 *
 * Parses the ZIP Central Directory (EOCD -> CDH -> Local Header) so it
 * handles files created with data descriptors (flag bit 3, where the local
 * file header has compressedSize === 0) as well as standard ZIP entries.
 */
export async function extractDocxText(arrayBuffer) {
  try {
    const bytes = new Uint8Array(arrayBuffer);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

    // 1. Locate End of Central Directory (EOCD) record: PK\x05\x06 (0x06054b50)
    const minEocdOffset = Math.max(0, bytes.length - 65557);
    let eocdOffset = -1;
    for (let i = bytes.length - 22; i >= minEocdOffset; i--) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }

    let entry = null;

    if (eocdOffset !== -1) {
      const cdEntryCount = view.getUint16(eocdOffset + 10, true);
      const cdOffset = view.getUint32(eocdOffset + 16, true);
      let pos = cdOffset;
      const decoder = new TextDecoder();

      for (let i = 0; i < cdEntryCount && pos + 46 <= bytes.length; i++) {
        if (view.getUint32(pos, true) !== 0x02014b50) break;

        const compressionMethod = view.getUint16(pos + 10, true);
        const compressedSize = view.getUint32(pos + 20, true);
        const fileNameLen = view.getUint16(pos + 28, true);
        const extraLen = view.getUint16(pos + 30, true);
        const commentLen = view.getUint16(pos + 32, true);
        const localHeaderOffset = view.getUint32(pos + 42, true);

        const nameBytes = bytes.subarray(pos + 46, pos + 46 + fileNameLen);
        const fileName = decoder.decode(nameBytes);

        if (fileName === 'word/document.xml') {
          if (localHeaderOffset + 30 <= bytes.length && view.getUint32(localHeaderOffset, true) === 0x04034b50) {
            const lhNameLen = view.getUint16(localHeaderOffset + 26, true);
            const lhExtraLen = view.getUint16(localHeaderOffset + 28, true);
            const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
            entry = { compressionMethod, compressedSize, dataStart };
          }
          break;
        }

        pos += 46 + fileNameLen + extraLen + commentLen;
      }
    }

    if (!entry || entry.dataStart + entry.compressedSize > bytes.length) {
      return '';
    }

    const compressedData = bytes.subarray(entry.dataStart, entry.dataStart + entry.compressedSize);
    let xmlText = '';

    if (entry.compressionMethod === 0) {
      xmlText = new TextDecoder().decode(compressedData);
    } else if (entry.compressionMethod === 8 && typeof DecompressionStream !== 'undefined') {
      const ds = new DecompressionStream('deflate-raw');
      const writer = ds.writable.getWriter();
      const reader = ds.readable.getReader();

      writer.write(compressedData);
      writer.close();

      const chunks = [];
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
      }

      const totalLength = chunks.reduce((sum, c) => sum + c.length, 0);
      const result = new Uint8Array(totalLength);
      let pos = 0;
      for (const chunk of chunks) {
        result.set(chunk, pos);
        pos += chunk.length;
      }
      xmlText = new TextDecoder().decode(result);
    } else {
      return '';
    }

    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlText, 'application/xml');
    if (xmlDoc.querySelector('parsererror')) {
      return '';
    }

    const ns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const paragraphs = xmlDoc.getElementsByTagNameNS(ns, 'p');
    const lines = [];

    for (let i = 0; i < paragraphs.length; i++) {
      const textNodes = paragraphs[i].getElementsByTagNameNS(ns, 't');
      let paragraphText = '';
      for (let j = 0; j < textNodes.length; j++) {
        paragraphText += textNodes[j].textContent || '';
      }
      lines.push(paragraphText);
    }

    return lines.join('\n');
  } catch (err) {
    console.warn('extractDocxText error:', err);
    return '';
  }
}
