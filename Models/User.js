import mongoose from "mongoose"





const UserSchema = new mongoose.Schema({
  name: { type: String, required: true },

  // ✅ either email or phone
  email: { type: String, unique: true, sparse: true, trim: true, lowercase: true },
  phone_number: { type: String, unique: true, sparse: true },

  pass: { type: String, required: true },
  role: { type: String, required: true },

  // OTP
  otp: { type: String, default: null },
  otpExpires: { type: Date, default: null },
  isVerified: { type: Boolean, default: false },

  // security
  passwordChangedAt: { type: Date, default: null },

  isActive: { type: Boolean, default: true },
  blockedAt: { type: Date, default: null },
  blockedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  // blockReason: { type: String, default: "" }



  inviteTokenHash: { type: String, default: null },
inviteTokenExpires: { type: Date, default: null },



resetPasswordOtp: { type: String },
resetPasswordOtpExpires: { type: Date },
resetPasswordOtpVerified: { type: Boolean, default: false }
});

export default mongoose.models.User || mongoose.model("User", UserSchema);