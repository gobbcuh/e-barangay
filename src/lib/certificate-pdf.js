import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

// FR-13: "generate a printable certificate in PDF, showing applicant
// details, purpose, issue date, valid-until date, prepared-by, and
// reference number, and stating that it is not valid without signature
// and dry seal." Runs entirely client-side (in the admin's browser, when
// a request is marked "Ready for pickup") — pdf-lib needs no server, which
// fits this project's "no backend server" architecture. The resulting
// bytes are uploaded to the `certificates` Storage bucket by the caller;
// this module only builds the PDF.
//
// BR-06 ("a printed certificate is valid only with the Punong Barangay's
// signature and the barangay dry seal") is why the disclaimer line below
// exists — this generated PDF is the base document staff print and have
// physically signed/sealed, not a substitute for that signature.
export async function buildCertificatePdf({
  referenceNumber,
  documentType,
  applicantName,
  applicantAddress,
  purpose,
  issueDate,
  validUntil,
  preparedBy,
  isForMinor,
  minorName,
}) {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([612, 792]); // US Letter, points
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.1, 0.1, 0.1);
  const muted = rgb(0.4, 0.4, 0.4);

  let y = 740;
  const left = 72;
  const right = 540;

  const centerText = (text, size, useFont) => {
    const width = useFont.widthOfTextAtSize(text, size);
    page.drawText(text, { x: (612 - width) / 2, y, size, font: useFont, color: ink });
    y -= size + 10;
  };
  const line = (label, value, size = 11) => {
    page.drawText(label, { x: left, y, size, font: bold, color: ink });
    page.drawText(String(value ?? ""), { x: left + 160, y, size, font, color: ink });
    y -= size + 12;
  };

  centerText("BARANGAY 902, ZONE 100, DISTRICT 6, MAYNILA", 11, bold);
  centerText("Office of the Punong Barangay", 10, font);
  y -= 10;
  centerText(documentType.toUpperCase(), 16, bold);
  y -= 16;

  line("Reference No.:", referenceNumber);
  line("Issued To:", applicantName);
  if (isForMinor) line("On Behalf Of (Minor):", minorName || "(name not provided)");
  line("Address:", applicantAddress);
  line("Purpose:", purpose);
  line("Issue Date:", issueDate);
  line("Valid Until:", validUntil);
  line("Prepared By:", preparedBy);

  y -= 20;
  page.drawLine({
    start: { x: left, y },
    end: { x: right, y },
    thickness: 0.5,
    color: muted,
  });
  y -= 24;

  const disclaimer =
    "This document is not valid without the signature of the Punong Barangay and the official barangay dry seal.";
  page.drawText(disclaimer, { x: left, y, size: 9, font, color: muted, maxWidth: right - left });
  y -= 60;

  page.drawText("_______________________________", { x: left, y, size: 10, font, color: ink });
  y -= 14;
  page.drawText("Punong Barangay", { x: left, y, size: 9, font, color: muted });

  return pdfDoc.save();
}
