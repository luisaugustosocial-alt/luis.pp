import html2canvas from "html2canvas";

export async function downloadElementAsImage(element, filename) {
  if (!element) return;
  const canvas = await html2canvas(element, { backgroundColor: "#ffffff", scale: Math.min(3, window.devicePixelRatio || 2), useCORS: true });
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Não foi possível gerar a imagem.");
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
