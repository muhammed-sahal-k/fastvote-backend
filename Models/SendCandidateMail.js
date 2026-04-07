import nodemailer from "nodemailer";

export default async function sendCandidateAddedMail(toEmail, data) {
  const {
    candidate_name,
    election_name,
    election_type,
    state,
    year,
    party_name,
    constituency,
    invitedLocation,
  } = data || {};

  if (!toEmail) throw new Error("Candidate email missing");

  const transporter = nodemailer.createTransport({
    host: process.env.EMAIL_HOST || "smtp.gmail.com",
    port: Number(process.env.EMAIL_PORT || 587),
    secure: String(process.env.EMAIL_SECURE || "false") === "true", // false for 587
    auth: {
      user: process.env.EMAIL,
      pass: process.env.EMAIL_PASS,
    },
  });

  // ✅ verify SMTP connection (very useful)
  await transporter.verify();

  const subject = `Candidate Added: ${election_name || "Election"}`;

  const text = `
Hi ${candidate_name || "Candidate"},

You have been added as a candidate.

Election: ${election_name || "-"}
Type: ${election_type || "-"}
State: ${state || "-"}
Year: ${year || "-"}

Party: ${party_name || "-"}
Constituency: ${constituency || "-"}
Location: ${invitedLocation || "-"}

- FastVote
  `.trim();

  const html = `
  <div style="font-family: Arial, sans-serif; line-height:1.5">
    <h2>Hi ${candidate_name || "Candidate"},</h2>
    <p>You have been <b>added as a candidate</b>.</p>

    <h3>Election Details</h3>
    <ul>
      <li><b>Election:</b> ${election_name || "-"}</li>
      <li><b>Type:</b> ${election_type || "-"}</li>
      <li><b>State:</b> ${state || "-"}</li>
      <li><b>Year:</b> ${year || "-"}</li>
    </ul>

    <h3>Candidate Details</h3>
    <ul>
      <li><b>Party:</b> ${party_name || "-"}</li>
      <li><b>Constituency:</b> ${constituency || "-"}</li>
      <li><b>Location:</b> ${invitedLocation || "-"}</li>
    </ul>

    <p style="margin-top:16px;">- FastVote</p>
  </div>
  `;

  const info = await transporter.sendMail({
    from: `"FastVote" <${process.env.EMAIL}>`,
    to: toEmail,
    subject,
    text,
    html,
  });

  return info;
}
