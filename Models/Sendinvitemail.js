// import nodemailer from "nodemailer";

// export default async function sendInviteMail(toEmail, inviteLink) {
//   const transporter = nodemailer.createTransport({
//     service: "gmail",
//     auth: {
//       user: process.env.EMAIL_USER,
//       pass: process.env.EMAIL_PASS,
//     },
//   });

//   const html = `
//     <h2>Returning Officer Invite</h2>
//     <p>Click this link to continue:</p>
//     <p><a href="${inviteLink}" target="_blank">${inviteLink}</a></p>
//   `;

//   await transporter.sendMail({
//     from: `"FastVote" <${process.env.EMAIL_USER}>`,
//     to: toEmail,
//     subject: "FastVote - Returning Officer Invite",
//     html,
//   });
// }



// import nodemailer from "nodemailer";

// export default async function sendInviteMail(toEmail, inviteLink, tempPassword) {
//   const transporter = nodemailer.createTransport({
//     host: process.env.EMAIL_HOST,                 // smtp.gmail.com
//     port: Number(process.env.EMAIL_PORT || 587),  // 587
//     secure: String(process.env.EMAIL_SECURE) === "true", // false for 587
//     auth: {
//       user: process.env.EMAIL,               // your gmail
//       pass: process.env.EMAIL_PASS,               // app password
//     },
//   });

//   const html = `
//     <h2>FastVote - Returning Officer Invite</h2>
//     <p>You have been invited as a Returning Officer.</p>

//     <p><b>Temporary Password:</b> ${tempPassword}</p>

//     <p>Click to continue:</p>
//     <p><a href="${inviteLink}" target="_blank">${inviteLink}</a></p>

//     <p style="margin-top:10px;color:#888;">
//       Note: Please change your password after first login.
//     </p>
//   `;

//   await transporter.sendMail({
//     from: `"FastVote" <${process.env.EMAIL}>`,
//     to: toEmail,
//     subject: "FastVote - Returning Officer Invite",
//     html,
//   });
// }



import nodemailer from "nodemailer";

export default async function sendInviteMail(
  toEmail,
  inviteLink,
  tempPassword,
  electionName,
  invitedLocation
) {
  const transporter = nodemailer.createTransport({
    host: process.env.EMAIL_HOST,
    port: Number(process.env.EMAIL_PORT || 587),
    secure: String(process.env.EMAIL_SECURE) === "true",
    auth: {
      user: process.env.EMAIL,
      pass: process.env.EMAIL_PASS,
    },
  });

  const html = `
    <h2>FastVote - Returning Officer Invite</h2>
    <p>You have been invited as a Returning Officer.</p>

    <p><b>Election Name:</b> ${electionName}</p>
    <p><b>Invited Location:</b> ${invitedLocation}</p>

    <p><b>Temporary Password:</b> ${tempPassword}</p>

    <p>Click to continue:</p>
    <p><a href="${inviteLink}" target="_blank">${inviteLink}</a></p>

    <p style="margin-top:10px;color:#888;">
      Note: Please change your password after first login.
    </p>
  `;

  await transporter.sendMail({
    from: `"FastVote" <${process.env.EMAIL}>`,
    to: toEmail,
    subject: "FastVote - Returning Officer Invite",
    html,
  });
}
