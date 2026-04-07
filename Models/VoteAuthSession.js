import mongoose from "mongoose";

const VoteAuthSessionSchema = new mongoose.Schema(
  {
    voterUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    electionId: { type: mongoose.Schema.Types.ObjectId, ref: "elections", required: true, index: true },

    status: {
      type: String,
      enum: ["ACTIVE", "VERIFIED", "EXPIRED"],
      default: "ACTIVE",
      index: true,
    },

    // face step
    faceVerified: { type: Boolean, default: false },
    faceVerifiedAt: { type: Date, default: null },

    // otp step
    otpHash: { type: String, default: null },
    otpExpiresAt: { type: Date, default: null },
    otpVerified: { type: Boolean, default: false },
    otpVerifiedAt: { type: Date, default: null },

    otpAttempts: { type: Number, default: 0 },
    maxOtpAttempts: { type: Number, default: 5 },

    resendCount: { type: Number, default: 0 },
    lastOtpSentAt: { type: Date, default: null },

    // auto expiry (session)
    expiresAt: { type: Date, required: true, index: true },
  },
  { timestamps: true }
);

// one ACTIVE session per voter per election
VoteAuthSessionSchema.index(
  { voterUserId: 1, electionId: 1, status: 1 },
  { partialFilterExpression: { status: "ACTIVE" } }
);

// TTL cleanup (Mongo deletes after expiresAt)
VoteAuthSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model("voteauthsessions", VoteAuthSessionSchema);
