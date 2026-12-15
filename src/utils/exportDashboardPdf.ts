import { format } from "date-fns";
import * as echarts from "echarts";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";

interface ExportDashboardPdfOptions {
  element: HTMLElement;
  filename: string;
  subtitle?: string;
  title: string;
}

// Color de la franja superior y nombre al pie, según el portal activo.
const PORTAL_PDF = {
  issa: { color: [0, 90, 167], name: "Portal ISSA" },
  fia: { color: [0, 51, 161], name: "Portal FIA" },
} as const;

const PAGE_BACKGROUND = "#ffffff";
const CAPTURE_WIDTH = 1120;
const CAPTURE_SCALE = 2;

const getSafeFilename = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .toLowerCase();

const CHART_SELECTOR = "[_echarts_instance_]";

// Las gráficas son canvas y no se copian al clonar: cada una se vuelve a
// dibujar al ancho que ocupa en el PDF y se coloca como imagen.
const renderChartImage = (source: HTMLElement, width: number) => {
  const instance = echarts.getInstanceByDom(source);
  if (!instance || width <= 0) return null;
  const holder = document.createElement("div");
  const height = source.clientHeight || instance.getHeight();
  Object.assign(holder.style, {
    height: `${height}px`,
    left: "-10000px",
    position: "absolute",
    top: "0",
    width: `${width}px`,
  });
  document.body.appendChild(holder);
  const chart = echarts.init(holder, undefined, { width, height });
  try {
    chart.setOption({ ...instance.getOption(), animation: false });
    const image = document.createElement("img");
    image.src = chart.getDataURL({ pixelRatio: CAPTURE_SCALE, backgroundColor: "#ffffff" });
    Object.assign(image.style, { display: "block", height: "auto", width: "100%" });
    return image;
  } finally {
    chart.dispose();
    holder.remove();
  }
};

const createPdfCaptureNode = async (element: HTMLElement) => {
  const sourceCharts = Array.from(element.querySelectorAll<HTMLElement>(CHART_SELECTOR)).filter(
    (chart) => !chart.closest("[data-pdf-exclude]"),
  );
  const clone = element.cloneNode(true) as HTMLElement;

  clone.querySelectorAll("[data-pdf-exclude]").forEach((node) => node.remove());
  // Contenido que solo existe para el PDF (oculto en pantalla).
  clone.querySelectorAll<HTMLElement>("[data-pdf-only]").forEach((node) => {
    node.style.setProperty("display", "block", "important");
  });

  Object.assign(clone.style, {
    background: PAGE_BACKGROUND,
    boxSizing: "border-box",
    left: "-10000px",
    position: "absolute",
    top: "0",
    width: `${CAPTURE_WIDTH}px`,
    zIndex: "-1",
  });

  document.body.appendChild(clone);

  const clonedCharts = Array.from(clone.querySelectorAll<HTMLElement>(CHART_SELECTOR));
  const images: HTMLImageElement[] = [];
  clonedCharts.forEach((chart, index) => {
    const source = sourceCharts[index];
    const image = source ? renderChartImage(source, chart.clientWidth) : null;
    if (!image) return;
    chart.replaceChildren(image);
    chart.style.height = "auto";
    images.push(image);
  });
  await Promise.all(images.map((image) => image.decode().catch(() => undefined)));

  return clone;
};

interface PlacedSection {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  width: number;
  height: number;
}

// Acomoda las secciones en páginas sin partir ninguna: las que caben van en la
// misma página, y la que es más alta que una página se reduce hasta caber.
const layoutPages = (
  canvases: HTMLCanvasElement[],
  contentWidth: number,
  contentHeight: number,
  gap: number,
) => {
  const scale = contentWidth / (CAPTURE_WIDTH * CAPTURE_SCALE);
  const pages: PlacedSection[][] = [[]];
  let x = 0;
  let y = 0;
  let rowHeight = 0;

  for (const canvas of canvases) {
    const fit = Math.min(scale, contentWidth / canvas.width, contentHeight / canvas.height);
    const width = canvas.width * fit;
    const height = canvas.height * fit;

    if (x > 0 && x + width > contentWidth + 1) {
      x = 0;
      y += rowHeight + gap;
      rowHeight = 0;
    }
    if (y > 0 && y + height > contentHeight + 1) {
      pages.push([]);
      x = 0;
      y = 0;
      rowHeight = 0;
    }
    pages[pages.length - 1].push({ canvas, x, y, width, height });
    x += width + gap;
    rowHeight = Math.max(rowHeight, height);
  }

  return pages;
};

/**
 * Exporta un dashboard a PDF horizontal. Solo salen los bloques marcados con
 * `data-pdf-page-section`; si no hay ninguno, sale el elemento completo.
 */
export const exportDashboardPdf = async ({
  element,
  filename,
  subtitle,
  title,
}: ExportDashboardPdfOptions) => {
  const pdf = new jsPDF({ unit: "pt", format: "a4", orientation: "landscape" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 32;
  const bandHeight = 40;
  const contentTop = margin + bandHeight + 12;
  const contentWidth = pageWidth - margin * 2;
  const contentHeight = pageHeight - margin - 16 - contentTop;
  const portal = PORTAL_PDF[document.documentElement.dataset.portal === "fia" ? "fia" : "issa"];
  const captureNode = await createPdfCaptureNode(element);
  // html2canvas mide la línea base del texto con una imagen en línea; Tailwind
  // pone las imágenes en bloque y sin esto el texto sale corrido hacia abajo.
  const baselineFix = document.createElement("style");
  baselineFix.textContent = "body > div > img { display: inline !important; }";
  document.head.appendChild(baselineFix);

  try {
    const marked = Array.from(
      captureNode.querySelectorAll<HTMLElement>("[data-pdf-page-section]"),
    );
    const sections = marked.length > 0 ? marked : [captureNode];

    const canvases: HTMLCanvasElement[] = [];
    for (const section of sections) {
      section.style.margin = "0";
      const canvas = await html2canvas(section, {
        backgroundColor: PAGE_BACKGROUND,
        scale: CAPTURE_SCALE,
        useCORS: true,
        windowWidth: CAPTURE_WIDTH,
        // La aplicación en pantalla no se captura: copiarla por cada sección
        // multiplicaba el tiempo de generación.
        ignoreElements: (node) => node.id === "root",
      });
      if (canvas.width > 0 && canvas.height > 0) canvases.push(canvas);
    }

    const pages = layoutPages(canvases, contentWidth, contentHeight, 10);

    pages.forEach((placed, page) => {
      if (page > 0) pdf.addPage();

      pdf.setFillColor(portal.color[0], portal.color[1], portal.color[2]);
      pdf.roundedRect(margin, margin, contentWidth, bandHeight, 3, 3, "F");
      pdf.setTextColor(255, 255, 255);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(14);
      pdf.text(title, margin + 14, margin + 17);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8.5);
      pdf.text(
        subtitle || `Generado el ${format(new Date(), "dd/MM/yyyy HH:mm")}`,
        margin + 14,
        margin + 30,
      );

      for (const { canvas, x, y, width, height } of placed) {
        pdf.addImage(
          canvas.toDataURL("image/png"),
          "PNG",
          margin + x,
          contentTop + y,
          width,
          height,
          undefined,
          "FAST",
        );
      }

      pdf.setTextColor(79, 92, 105);
      pdf.setFontSize(8);
      pdf.text(portal.name, margin, pageHeight - margin + 8);
      pdf.text(`Página ${page + 1} de ${pages.length}`, pageWidth - margin, pageHeight - margin + 8, {
        align: "right",
      });
    });

    pdf.save(
      `${getSafeFilename(filename) || "dashboard"}-${format(new Date(), "yyyy-MM-dd")}.pdf`,
    );
  } finally {
    captureNode.remove();
    baselineFix.remove();
  }
};
