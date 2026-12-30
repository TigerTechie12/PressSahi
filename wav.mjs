// Validate the RIFF chunk layout before submitting user audio to Sarvam.
export const uploadLimit = 8 * 1024 * 1024;

export function wavDuration(bytes) {
  const tag = offset => bytes.toString('ascii', offset, offset + 4);
  if (bytes.length < 44 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE' ||
      bytes.readUInt32LE(4) + 8 !== bytes.length) return 0;
  let rate = 0, frameSize = 0, dataSize = 0;
  for (let i = 12; i + 8 <= bytes.length;) {
    const size = bytes.readUInt32LE(i + 4), start = i + 8;
    if (size > bytes.length - start) return 0;
    if (tag(i) === 'fmt ') {
      if (size < 16 || rate || bytes.readUInt16LE(start) !== 1) return 0;
      const channels = bytes.readUInt16LE(start + 2), bits = bytes.readUInt16LE(start + 14);
      rate = bytes.readUInt32LE(start + 4);
      frameSize = channels * bits / 8;
      if (![1, 2].includes(channels) || ![8,16,24,32].includes(bits) || !rate ||
          bytes.readUInt16LE(start + 12) !== frameSize || bytes.readUInt32LE(start + 8) !== rate * frameSize) return 0;
    }
    if (tag(i) === 'data') {
      if (dataSize) return 0;
      dataSize = size;
    }
    i = start + size + (size % 2);
  }
  return rate && frameSize && dataSize % frameSize === 0 ? dataSize / (rate * frameSize) : 0;
}
