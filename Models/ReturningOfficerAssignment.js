import mongoose from "mongoose";

const ReturningOfficerAssignmentSchema = new mongoose.Schema(
  {
    roUserId: {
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

    // snapshot/context (invite time)
    state: { type: String, required: true, trim: true, lowercase: true },
    approves_for: { type: String, required: true, enum: ["ASSEMBLY", "LOKSABHA"] },

    invitedLocation: { type: String, required: true, trim: true },

    // optional constituency mapping if you need
    assembly_constituency_name: { type: String, default: "", trim: true },
    loksabha_constituency_name: { type: String, default: "", trim: true },
    ward: { type: String, default: "", trim: true },

    invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },

    status: { type: String, enum: ["ACTIVE", "EXPIRED", "REVOKED"], default: "ACTIVE" },
  },
  { timestamps: true }
);

// prevent duplicate assignment for same election + RO
ReturningOfficerAssignmentSchema.index({ roUserId: 1, electionId: 1 }, { unique: true });

export default mongoose.model("ReturningOfficerAssignment", ReturningOfficerAssignmentSchema);
