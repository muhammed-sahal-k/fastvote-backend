import nodemailer from "nodemailer";

const sendOtpMail = async (email, otp) => {
    const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: {
            user: process.env.EMAIL,
            pass: process.env.EMAIL_PASS
        }
    });

    await transporter.sendMail({
        from: `"FastVote" <${process.env.EMAIL}>`,
        to: email,
        subject: "FastVote OTP Verification",

        // 🔹 TEXT version (very important)
        text: `Your FastVote OTP is ${otp}. It is valid for 5 minutes.`,

        // 🔹 HTML version (nice looking)
        html: `
      <div style="font-family: Arial; font-size:16px">
        <h2 style="color:#000">FastVote OTP</h2>
        <p>Your OTP is:</p>
        <h1 style="letter-spacing:4px;color:#000">${otp}</h1>
        <p>Valid for 5 minutes</p>
      </div>
    `
    });
};

export default sendOtpMail;



function generateOtp() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

