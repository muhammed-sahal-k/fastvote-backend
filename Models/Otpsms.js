// import twilio from "twilio";

// export default async function sendOtpSms(toPhone, otp) {
//   const accountSid = (process.env.TWILIO_ACCOUNT_SID || "").trim();
//   const authToken = (process.env.TWILIO_AUTH_TOKEN || "").trim();
//   const fromPhone = (process.env.TWILIO_PHONE_NUMBER || "").trim();

//   // ✅ quick validations
//   if (!accountSid.startsWith("AC")) {
//     throw new Error("TWILIO_ACCOUNT_SID must start with AC");
//   }
//   if (!authToken) {
//     throw new Error("TWILIO_AUTH_TOKEN missing");
//   }
//   if (!fromPhone.startsWith("+")) {
//     throw new Error("TWILIO_PHONE_NUMBER must be in E.164 format like +1xxxxxxxxxx");
//   }

//   const to = (toPhone || "").replace(/\s+/g, "");
//   if (!to.startsWith("+")) {
//     throw new Error("Phone must be in E.164 format like +91xxxxxxxxxx");
//   }

//   const client = twilio(accountSid, authToken);

//   try {
//     const result = await client.messages.create({
//       body: `FastVote OTP: ${otp}. Valid for 5 minutes.`,
//       from: fromPhone,
//       to,
//     });

//     console.log("✅ Twilio SMS sent:", result.sid);
//     return true;
//   } catch (err) {
//     console.log("❌ Twilio SMS error:", err.message);
//     throw err;
//   }
// }


import twilio from "twilio";

export default async function sendOtpSms(toPhone, otp) {
  const accountSid = (process.env.TWILIO_ACCOUNT_SID || "").trim();
  const authToken = (process.env.TWILIO_AUTH_TOKEN || "").trim();
  const fromPhone = (process.env.TWILIO_PHONE_NUMBER || "").trim();

  const client = twilio(accountSid, authToken);

  return client.messages.create({
    body: `FastVote OTP: ${otp}. Valid for 5 minutes.`,
    from: fromPhone,
    to: (toPhone || "").replace(/\s+/g, ""),
  });
}