import nodemailer from "nodemailer";

export default async function sendCandidateUpdatedMail(toEmail, data) {
  if (!toEmail) throw new Error("Candidate email missing");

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

  const subject = `Candidate Details Updated - ${data?.election_name || "FastVote"}`;

  const html = `
  <div style="font-family: Arial, sans-serif; line-height:1.6">
    <h2>Hi ${data?.candidate_name || "Candidate"},</h2>
    <p>Your candidate details have been <b>updated</b> in FastVote.</p>

    <h3>Election</h3>
    <ul>
      <li><b>Name:</b> ${data?.election_name || "-"}</li>
      <li><b>Type:</b> ${data?.election_type || "-"}</li>
      <li><b>State:</b> ${data?.state || "-"}</li>
      <li><b>Year:</b> ${data?.year || "-"}</li>
      <li><b>Constituency:</b> ${data?.constituency || "-"}</li>
    </ul>

    <h3>Updated Candidate Details</h3>
    <ul>
      <li><b>Candidate ID:</b> ${data?.candidate_id_number || "-"}</li>
      <li><b>Party:</b> ${data?.party_name || "-"}</li>
      <li><b>Ward:</b> ${data?.ward || "-"}</li>
    </ul>

    <p>If you did not request this update, please contact support.</p>
    <p style="margin-top:16px;">- FastVote</p>
  </div>`;

  const text = `
Hi ${data?.candidate_name || "Candidate"},
Your candidate details have been updated in FastVote.

Election: ${data?.election_name || "-"}
Type: ${data?.election_type || "-"}
State: ${data?.state || "-"}
Year: ${data?.year || "-"}
Constituency: ${data?.constituency || "-"}

Candidate ID: ${data?.candidate_id_number || "-"}
Party: ${data?.party_name || "-"}
Ward: ${data?.ward || "-"}

- FastVote
  `.trim();

  const info = await transporter.sendMail({
    from: `"FastVote" <${process.env.EMAIL}>`,
    to: toEmail,
    subject,
    text,
    html,
  });

  return info;
}
