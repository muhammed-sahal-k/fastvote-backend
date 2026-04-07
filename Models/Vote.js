import mongoose from "mongoose";

const VoteSchema = new mongoose.Schema(
  {
    electionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "elections",
      required: true,
      index: true,
    },
    candidateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "candidates",
      required: true,
      index: true,
    },
    voterUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "users",
      required: true,
      index: true,
    },

    state: { type: String, default: "" },

    constituency_type: {
      type: String,
      enum: ["ASSEMBLY", "LOKSABHA"],
      required: true,
    },

    assembly_constituency_name: { type: String, default: "" },
    loksabha_constituency_name: { type: String, default: "" },
    ward: { type: String, default: "" },

    castAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

// ✅ one voter can vote only once per election
VoteSchema.index({ electionId: 1, voterUserId: 1 }, { unique: true });

export default mongoose.model("votes", VoteSchema);
