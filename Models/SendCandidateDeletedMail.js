import nodemailer from "nodemailer";

export default async function sendCandidateDeletedMail(toEmail, data) {
  const transporter = nodemailer.createTransport({
    host: process.env.EMAIL_HOST || "smtp.gmail.com",
    port: Number(process.env.EMAIL_PORT || 587),
    secure: String(process.env.EMAIL_SECURE || "false") === "true",
    auth: {
      user: process.env.EMAIL,
      pass: process.env.EMAIL_PASS,
    },
  });

  await transporter.verify();

  const subject = `Removed from Candidate List - ${data?.election_name || "FastVote"}`;

  const html = `
  <div style="font-family: Arial, sans-serif; line-height:1.6">
    <h2>Hi ${data?.candidate_name || "Candidate"},</h2>
    <p>Your candidate record has been <b>removed</b> from FastVote.</p>

    <h3>Election Details</h3>
    <ul>
      <li><b>Election:</b> ${data?.election_name || "-"}</li>
      <li><b>Type:</b> ${data?.election_type || "-"}</li>
      <li><b>State:</b> ${data?.state || "-"}</li>
      <li><b>Year:</b> ${data?.year || "-"}</li>
      <li><b>Constituency:</b> ${data?.constituency || "-"}</li>
    </ul>

    <h3>Your Candidate Record</h3>
    <ul>
      <li><b>Candidate ID:</b> ${data?.candidate_id_number || "-"}</li>
      <li><b>Party:</b> ${data?.party_name || "-"}</li>
      <li><b>Ward:</b> ${data?.ward || "-"}</li>
    </ul>

    <p style="color:#b00020">
      If you believe this was not authorized, contact the election administrator immediately.
    </p>

    <p>- FastVote</p>
  </div>
  `;

  return transporter.sendMail({
    from: `"FastVote" <${process.env.EMAIL}>`,
    to: toEmail,
    subject,
    html,
  });
}
