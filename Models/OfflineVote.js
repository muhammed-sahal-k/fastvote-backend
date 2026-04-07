import mongoose from "mongoose";

const OfflineVoteSchema = new mongoose.Schema(
  {
    voterUserId: { type: mongoose.Schema.Types.ObjectId, ref: "users", required: true, index: true },
    electionId: { type: mongoose.Schema.Types.ObjectId, ref: "elections", required: true, index: true },

    // officer who marked
    markedByOfficerUserId: { type: mongoose.Schema.Types.ObjectId, ref: "users", required: true },

    // minimal fields only
    state: { type: String, default: "" },
    constituency_type: { type: String, enum: ["ASSEMBLY", "LOKSABHA"], required: true },

    castAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

// ✅ prevent duplicates: one voter can be marked only once per election
OfflineVoteSchema.index({ voterUserId: 1, electionId: 1 }, { unique: true });

export default mongoose.model("offlinevotes", OfflineVoteSchema);
