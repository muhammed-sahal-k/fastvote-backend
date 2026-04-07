




















import fs from "fs";
import path from "path";
import PDFDocument from "pdfkit";

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function formatDateTime(dt) {
  try {
    const d = new Date(dt);
    return d.toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return String(dt || "");
  }
}

export default async function generateVoteCertificatePdf({
  outputPath,
  certificateNo,
  voterName,
  issuedAt,
  election_name,
  election_type,
  state,
  year,
}) {
  return new Promise((resolve, reject) => {
    try {
      ensureDir(path.dirname(outputPath));

      const doc = new PDFDocument({
        size: "A4",
        margin: 50,
        info: {
          Title: "Voter Participation Certificate",
          Author: "FastVote",
          Subject: "Vote Participation Proof",
          Keywords: "FastVote, certificate, voter, election",
        },
      });

      const stream = fs.createWriteStream(outputPath);
      doc.pipe(stream);

      // ---------- Helpers ----------
      const page = { w: 595.28, h: 841.89 }; // A4 in points
      const M = 50;

      const drawOuterBorder = () => {
        doc
          .save()
          .lineWidth(2)
          .rect(28, 28, page.w - 56, page.h - 56)
          .stroke("#1f2937")
          .lineWidth(1)
          .rect(38, 38, page.w - 76, page.h - 76)
          .stroke("#9ca3af")
          .restore();
      };

      const drawWatermark = () => {
        doc.save();
        doc.rotate(-25, { origin: [page.w / 2, page.h / 2] });
        doc
          .font("Helvetica-Bold")
          .fontSize(70)
          .fillColor("#e5e7eb")
          .opacity(0.25)
          .text("FASTVOTE", 0, page.h / 2 - 50, {
            align: "center",
            width: page.w,
          });
        doc.opacity(1).restore();
      };

      const drawHeader = () => {
        doc
          .font("Helvetica-Bold")
          .fontSize(16)
          .fillColor("#111827")
          .text("GOVERNMENT OF INDIA", M, 90, { align: "center" });

        doc
          .moveDown(0.3)
          .font("Helvetica")
          .fontSize(12)
          .fillColor("#374151")
          .text("ELECTION COMMISSION", { align: "center" });

        // divider line
        doc
          .moveTo(M + 60, 145)
          .lineTo(page.w - (M + 60), 145)
          .lineWidth(1)
          .stroke("#d1d5db");

        doc
          .font("Helvetica-Bold")
          .fontSize(18)
          .fillColor("#111827")
          .text("VOTER PARTICIPATION CERTIFICATE", M, 165, { align: "center" });

        doc
          .font("Helvetica")
          .fontSize(10)
          .fillColor("#6b7280")
          .text("This certificate acknowledges successful participation in a democratic election.", M, 190, {
            align: "center",
          });
      };

      const drawTopMeta = () => {
        const y = 230;

        doc
          .font("Helvetica")
          .fontSize(10)
          .fillColor("#111827")
          .text(`Certificate No: `, M, y, { continued: true })
          .font("Helvetica-Bold")
          .text(`${certificateNo || "-"}`);

        doc
          .font("Helvetica")
          .fontSize(10)
          .fillColor("#111827")
          .text(`Issued On: `, M, y, {
            align: "right",
            width: page.w - 2 * M,
            continued: true,
          })
          .font("Helvetica-Bold")
          .text(`${formatDateTime(issuedAt)}`, {
            align: "right",
            width: page.w - 2 * M,
          });
      };

      const drawBody = () => {
        doc
          .font("Helvetica-Bold")
          .fontSize(14)
          .fillColor("#0f172a")
          .text("CONGRATULATIONS!", M, 275, { align: "center" });

        const bodyText =
          `This is to certify that ${voterName ? voterName : "the voter"} ` +
          `has successfully exercised their democratic right by casting a valid vote in the election mentioned below.`;

        doc
          .font("Helvetica")
          .fontSize(12)
          .fillColor("#111827")
          .text(bodyText, M + 20, 315, {
            width: page.w - 2 * (M + 20),
            align: "justify",
            lineGap: 4,
          });
      };

      const drawElectionDetailsBox = () => {
        const boxX = M;
        const boxY = 410;
        const boxW = page.w - 2 * M;
        const boxH = 165;

        // box
        doc
          .save()
          .roundedRect(boxX, boxY, boxW, boxH, 10)
          .lineWidth(1)
          .stroke("#9ca3af")
          .restore();

        // header strip
        doc
          .save()
          .roundedRect(boxX, boxY, boxW, 34, 10)
          .fill("#f3f4f6")
          .restore();

        doc
          .font("Helvetica-Bold")
          .fontSize(12)
          .fillColor("#111827")
          .text("Election Details", boxX + 15, boxY + 10);

        const leftX = boxX + 18;
        const startY = boxY + 55;
        const gap = 26;

        const labelStyle = () => doc.font("Helvetica").fontSize(11).fillColor("#374151");
        const valueStyle = () => doc.font("Helvetica-Bold").fontSize(11).fillColor("#111827");

        labelStyle().text("Election Name:", leftX, startY);
        valueStyle().text(election_name || "-", leftX + 120, startY, { width: boxW - 150 });

        labelStyle().text("Election Type:", leftX, startY + gap);
        valueStyle().text(election_type || "-", leftX + 120, startY + gap);

        labelStyle().text("State:", leftX, startY + gap * 2);
        valueStyle().text(state || "-", leftX + 120, startY + gap * 2);

        labelStyle().text("Year:", leftX, startY + gap * 3);
        valueStyle().text(String(year || "-"), leftX + 120, startY + gap * 3);
      };

      const drawFooter = () => {
        const y = 610;

        doc
          .font("Helvetica")
          .fontSize(10)
          .fillColor("#374151")
          .text(
            "This certificate confirms participation only and does not disclose vote preference.",
            M,
            y,
            { align: "center" }
          );

        doc
          .moveDown(0.8)
          .fontSize(10)
          .fillColor("#374151")
          .text("This is a system-generated certificate and does not require a physical signature.", {
            align: "center",
          });

        // signature area
        doc
          .moveTo(M + 60, 720)
          .lineTo(page.w - (M + 60), 720)
          .lineWidth(1)
          .stroke("#d1d5db");

        doc
          .font("Helvetica-Bold")
          .fontSize(11)
          .fillColor("#111827")
          .text("Election Authority", M, 730, { align: "center" });

        doc
          .font("Helvetica")
          .fontSize(9)
          .fillColor("#6b7280")
          .text("Powered by FastVote", M, 755, { align: "center" });
      };

      // ---------- Draw Certificate ----------
      drawOuterBorder();
      drawWatermark();
      drawHeader();
      drawTopMeta();
      drawBody();
      drawElectionDetailsBox();
      drawFooter();

      doc.end();

      stream.on("finish", () => resolve(true));
      stream.on("error", reject);
    } catch (e) {
      reject(e);
    }
  });
}










