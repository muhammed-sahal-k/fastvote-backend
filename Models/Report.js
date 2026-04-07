import mongoose from "mongoose";

const ReportSchema = new mongoose.Schema(
  {
    electionId: { type: mongoose.Schema.Types.ObjectId, ref: "Election", required: true },

    voterId: { type: mongoose.Schema.Types.ObjectId, ref: "Voters", required: true }, // your voter model name "Voters"
    voterUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },

    officerUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    officerId: { type: mongoose.Schema.Types.ObjectId, ref: "Officer", required: true },

    state: { type: String, required: true, lowercase: true, trim: true },

    // officer typed epic to confirm identity
    epic_input: { type: String, required: true, trim: true },

    reason: {
      type: String,
      enum: ["DOUBLE_VOTE_ATTEMPT", "SUSPICIOUS", "OTHER"],
      default: "DOUBLE_VOTE_ATTEMPT",
    },

    note: { type: String, default: "" },

    status: { type: String, enum: ["OPEN", "RESOLVED"], default: "OPEN" },

    adminAction: {
      action: { type: String, enum: ["NONE", "BLOCKED_USER", "UNBLOCKED_USER"], default: "NONE" },
      actionBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
      actionAt: { type: Date, default: null },
    },
  },
  { timestamps: true }
);

// one officer can report same voter only once per election
ReportSchema.index({ electionId: 1, voterId: 1, officerUserId: 1 }, { unique: true });

export default mongoose.model("Report", ReportSchema);
