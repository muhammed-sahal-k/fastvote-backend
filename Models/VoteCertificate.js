import mongoose from "mongoose";

const VoteCertificateSchema = new mongoose.Schema(
  {
    voterUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    electionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Election",
      required: true,
      index: true,
    },

    election_name: { type: String, required: true },
    election_type: { type: String, required: true },
    state: { type: String, required: true },
    year: { type: Number, required: true },

    voteId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vote",
      required: true,
      unique: true,
    },

    certificateNo: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    // 🔓 public URL (old system)
    pdfUrl: { type: String, required: true },

    issuedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

// 1 voter → 1 election → 1 certificate
VoteCertificateSchema.index({ voterUserId: 1, electionId: 1 }, { unique: true });

export default mongoose.model("VoteCertificate", VoteCertificateSchema);
