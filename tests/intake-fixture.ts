export function scannedPdf(
  jpeg: Buffer,
  width: number,
  height: number,
  page = 1,
  mediaBox = { width, height },
) {
  const image = `${jpeg.toString("hex")}>`;
  const draw = `q ${mediaBox.width} 0 0 ${mediaBox.height} 0 0 cm /Scan Do Q`;
  const firstPage =
    "BT /F1 18 Tf 50 700 Td (This unselected page must not appear in the OCR result.) Tj ET";
  const pdfPages =
    page === 2 ? "/Count 2 /Kids [6 0 R 3 0 R]" : "/Count 1 /Kids [3 0 R]";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages ${pdfPages} >>`,
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${mediaBox.width} ${mediaBox.height}] /Resources << /XObject << /Scan 4 0 R >> >> /Contents 5 0 R >>`,
    `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCIIHexDecode /DCTDecode] /Length ${image.length} >>\nstream\n${image}\nendstream`,
    `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`,
  ];
  if (page === 2)
    objects.push(
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 8 0 R >> >> /Contents 7 0 R >>",
      `<< /Length ${firstPage.length} >>\nstream\n${firstPage}\nendstream`,
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    );
  let result = "%PDF-1.4\n";
  const offsets = ["0000000000 65535 f \n"];
  objects.forEach((value, index) => {
    offsets.push(`${String(result.length).padStart(10, "0")} 00000 n \n`);
    result += `${index + 1} 0 obj\n${value}\nendobj\n`;
  });
  return Buffer.from(
    `${result}xref\n0 ${offsets.length}\n${offsets.join("")}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${result.length}\n%%EOF\n`,
  );
}
