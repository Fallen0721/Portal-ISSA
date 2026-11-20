import { format } from "date-fns";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";

interface ExportDashboardPdfOptions {
  element: HTMLElement;
  filename: string;
  subtitle?: string;
  title: string;
}

const getSafeFilename = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .toLowerCase();

const createPdfCaptureNode = (element: HTMLElement) => {
  const sourceCanvases = Array.from(element.querySelectorAll("canvas")).filter(
    (canvas) => !canvas.closest("[data-pdf-exclude]"),
  );
  const clone = element.cloneNode(true) as HTMLElement;

  clone.querySelectorAll("[data-pdf-exclude]").forEach((node) => node.remove());
  // Contenido que solo existe para el PDF (oculto en pantalla).
  clone.querySelectorAll<HTMLElement>("[data-pdf-only]").forEach((node) => {
    node.style.display = "block";
  });

  Object.assign(clone.style, {
    background: "#f8fafc",
    boxSizing: "border-box",
    left: "-10000px",
    padding: "24px",
    position: "absolute",
    top: "0",
    width: "1120px",
    zIndex: "-1",
  });

  clone.querySelectorAll<HTMLElement>("[data-pdf-grid='statistical']").forEach((node) => {
    node.style.display = "block";
  });

  clone.querySelectorAll<HTMLElement>("[data-pdf-card]").forEach((node) => {
    node.style.marginBottom = "24px";
    node.style.width = "100%";
  });

  clone.querySelectorAll<HTMLElement>(".shadow-sm, .shadow-md, .shadow-lg").forEach((node) => {
    node.style.boxShadow = "none";
  });

  document.body.appendChild(clone);

  const clonedCanvases = Array.from(clone.querySelectorAll("canvas"));
  clonedCanvases.forEach((canvas, index) => {
    const source = sourceCanvases[index];
    if (!source) return;

    canvas.width = source.width;
    canvas.height = source.height;
    canvas.style.width = source.style.width;
    canvas.style.height = source.style.height;
    const context = canvas.getContext("2d");
    if (context) {
      context.drawImage(source, 0, 0);
    }
  });

  return clone;
};

export const exportDashboardPdf = async ({
  element,
  filename,
  subtitle,
  title,
}: ExportDashboardPdfOptions) => {
  const document = new jsPDF({
    unit: "pt",
    format: "a4",
    orientation: "landscape",
  });
  const pageWidth = document.internal.pageSize.getWidth();
  const pageHeight = document.internal.pageSize.getHeight();
  const margin = 32;
  const headerHeight = 58;
  const footerHeight = 24;
  const contentWidth = pageWidth - margin * 2;
  const contentHeight = pageHeight - margin * 2 - headerHeight - footerHeight;
  const captureNode = createPdfCaptureNode(element);

  try {
    const sectionNodes = captureNode.hasAttribute("data-pdf-sectioned")
      ? Array.from(
          captureNode.querySelectorAll<HTMLElement>("[data-pdf-page-section]"),
        )
      : [];

    if (sectionNodes.length > 0) {
      const sectionCanvases: HTMLCanvasElement[] = [];
      for (const section of sectionNodes) {
        section.style.margin = "0";
        section.style.width = "100%";
        sectionCanvases.push(
          await html2canvas(section, {
            backgroundColor: "#f8fafc",
            scale: 2,
            useCORS: true,
            windowWidth: captureNode.scrollWidth,
          }),
        );
      }

      const totalPages = sectionCanvases.length;
      sectionCanvases.forEach((sectionCanvas, page) => {
        if (page > 0) document.addPage();

        document.setFillColor(0, 90, 167);
        document.roundedRect(margin, margin, contentWidth, 42, 10, 10, "F");
        document.setTextColor(255, 255, 255);
        document.setFont("helvetica", "bold");
        document.setFontSize(15);
        document.text(title, margin + 16, margin + 18);
        document.setFont("helvetica", "normal");
        document.setFontSize(8.5);
        document.text(
          subtitle || `Generado el ${format(new Date(), "dd/MM/yyyy HH:mm")}`,
          margin + 16,
          margin + 32,
        );

        document.setTextColor(100, 116, 139);
        document.setFontSize(8);
        document.text(
          `Pagina ${page + 1} de ${totalPages}`,
          pageWidth - margin,
          pageHeight - margin + 4,
          { align: "right" },
        );
        document.text("Portal ISSA", margin, pageHeight - margin + 4);

        const scale = Math.min(
          contentWidth / sectionCanvas.width,
          contentHeight / sectionCanvas.height,
        );
        const imageWidth = sectionCanvas.width * scale;
        const imageHeight = sectionCanvas.height * scale;
        const imageX = margin + (contentWidth - imageWidth) / 2;

        document.addImage(
          sectionCanvas.toDataURL("image/png"),
          "PNG",
          imageX,
          margin + headerHeight,
          imageWidth,
          imageHeight,
        );
      });

      document.save(
        `${getSafeFilename(filename) || "dashboard"}-${format(new Date(), "yyyy-MM-dd")}.pdf`,
      );
      return;
    }

    const canvas = await html2canvas(captureNode, {
      backgroundColor: "#f8fafc",
      scale: 2,
      useCORS: true,
      windowWidth: captureNode.scrollWidth,
    });

    const imgWidth = contentWidth;
    const pageCanvasHeight = Math.floor((contentHeight * canvas.width) / imgWidth);
    const breakPoints = Array.from(
      captureNode.querySelectorAll<HTMLElement>("[data-pdf-page-break-before]"),
    )
      .map((node) =>
        Math.max(
          0,
          Math.floor(
            ((node.getBoundingClientRect().top -
              captureNode.getBoundingClientRect().top) *
              canvas.height) /
              captureNode.scrollHeight,
          ),
        ),
      )
      .filter((point) => point > 0 && point < canvas.height)
      .sort((a, b) => a - b);
    const slices: { y: number; height: number }[] = [];
    let currentY = 0;

    for (const breakPoint of breakPoints) {
      let remaining = breakPoint - currentY;
      while (remaining > pageCanvasHeight) {
        slices.push({ y: currentY, height: pageCanvasHeight });
        currentY += pageCanvasHeight;
        remaining -= pageCanvasHeight;
      }
      if (remaining > 0) {
        slices.push({ y: currentY, height: remaining });
      }
      currentY = breakPoint;
    }

    while (currentY < canvas.height) {
      const height = Math.min(pageCanvasHeight, canvas.height - currentY);
      slices.push({ y: currentY, height });
      currentY += height;
    }

    const totalPages = Math.max(1, slices.length);

    const drawHeader = (pageNumber: number) => {
      document.setFillColor(0, 90, 167);
      document.roundedRect(margin, margin, contentWidth, 42, 10, 10, "F");
      document.setTextColor(255, 255, 255);
      document.setFont("helvetica", "bold");
      document.setFontSize(15);
      document.text(title, margin + 16, margin + 18);
      document.setFont("helvetica", "normal");
      document.setFontSize(8.5);
      document.text(
        subtitle || `Generado el ${format(new Date(), "dd/MM/yyyy HH:mm")}`,
        margin + 16,
        margin + 32,
      );

      document.setTextColor(100, 116, 139);
      document.setFontSize(8);
      document.text(
        `Pagina ${pageNumber} de ${totalPages}`,
        pageWidth - margin,
        pageHeight - margin + 4,
        { align: "right" },
      );
      document.text("Portal ISSA", margin, pageHeight - margin + 4);
    };

    slices.forEach((slice, page) => {
      if (page > 0) document.addPage();

      const pageCanvas = window.document.createElement("canvas");
      pageCanvas.width = canvas.width;
      pageCanvas.height = slice.height;
      const context = pageCanvas.getContext("2d");

      if (!context) {
        throw new Error("No se pudo preparar el PDF del dashboard");
      }

      context.drawImage(
        canvas,
        0,
        slice.y,
        canvas.width,
        slice.height,
        0,
        0,
        canvas.width,
        slice.height,
      );

      drawHeader(page + 1);
      document.addImage(
        pageCanvas.toDataURL("image/png"),
        "PNG",
        margin,
        margin + headerHeight,
        imgWidth,
        (slice.height * imgWidth) / canvas.width,
      );
    });

    document.save(
      `${getSafeFilename(filename) || "dashboard"}-${format(new Date(), "yyyy-MM-dd")}.pdf`,
    );
  } finally {
    captureNode.remove();
  }
};
