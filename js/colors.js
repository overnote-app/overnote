// Paket renkleri. Kayıtlarda renk kodu değil, buradaki kimlik (id) saklanır.
export const COLORS = [
  { id: "red", name: "Kırmızı", hex: "#ef4444" },
  { id: "orange", name: "Turuncu", hex: "#fb6a14" },
  { id: "yellow", name: "Sarı", hex: "#f59e0b" },
  { id: "green", name: "Yeşil", hex: "#43cc47" },
  { id: "blue", name: "Mavi", hex: "#0a84ff" },
  { id: "purple", name: "Mor", hex: "#a259f7" },
  { id: "pink", name: "Pembe", hex: "#ec4899" },
  { id: "red-pastel", name: "Pastel kırmızı", hex: "#fca5a5" },
  { id: "orange-pastel", name: "Pastel turuncu", hex: "#fdba74" },
  { id: "yellow-pastel", name: "Pastel sarı", hex: "#fde68a" },
  { id: "green-pastel", name: "Pastel yeşil", hex: "#9be8a0" },
  { id: "blue-pastel", name: "Pastel mavi", hex: "#8cc6ff" },
  { id: "purple-pastel", name: "Pastel mor", hex: "#cdb4fe" },
  { id: "pink-pastel", name: "Pastel pembe", hex: "#f9a8d4" },
];

export function colorHex(id) {
  return (COLORS.find((color) => color.id === id) ?? COLORS[0]).hex;
}

/** Verilen paketlerde kullanılmayan ilk renk; hepsi kullanılmışsa ilk renk. */
export function firstUnusedColor(packages) {
  return (COLORS.find((color) => !packages.some((pkg) => pkg.color === color.id)) ?? COLORS[0]).id;
}
