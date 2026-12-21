const symbols = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. *$/+%";
const patterns = [
  "bsbSBsBsb","BsbSbsbsB","bsBSbsbsB","BsBSbsbsb","bsbSBsbsB","BsbSBsbsb","bsBSBsbsb","bsbSbsBsB","BsbSbsBsb","bsBSbsBsb",
  "BsbsbSbsB","bsBsbSbsB","BsBsbSbsb","bsbsBSbsB","BsbsBSbsb","bsBsBSbsb","bsbsbSBsB","BsbsbSBsb","bsBsbSBsb","bsbsBSBsb",
  "BsbsbsbSB","bsBsbsbSB","BsBsbsbSb","bsbsBsbSB","BsbsBsbSb","bsBsBsbSb","bsbsbsBSB","BsbsbsBSb","bsBsbsBSb","bsbsBsBSb",
  "BSbsbsbsB","bSBsbsbsB","BSBsbsbsb","bSbsBsbsB","BSbsBsbsb","bSBsBsbsb","bSbsbsBsB","BSbsbsBsb","bSBsbsBsb","bSbsBsBsb",
  "bSbSbSbsb","bSbSbsbSb","bSbsbSbSb","bsbSbSbSb",
];

export function code39(value: string) {
  if (!/^[0-9A-Z. $/+%-]{1,28}$/.test(value)) return null;
  const sequence = "*" + value + "*";
  let width = 10;
  const bars: { x: number; w: number }[] = [];
  for (const s of sequence) {
    const p = patterns[symbols.indexOf(s)];
    for (const part of p) {
      const w = part === part.toUpperCase() ? 3 : 1;
      if (part.toLowerCase() === "b") bars.push({ x: width, w });
      width += w;
    }
    width++;
  }
  return { width: width + 9, bars };
}

