import mongoose from "mongoose";

const CandidateSchema = new mongoose.Schema(
  {
    // election mapping
    electionId: { type: mongoose.Schema.Types.ObjectId, ref: "Election", required: true },

    // candidate info
    candidate_name: { type: String, required: true, trim: true },
    candidate_email: { type: String, required: true, trim: true, lowercase: true },
    candidate_id_number: { type: String, required: true, trim: true }, // your internal ID / EPIC-like / whatever

    party_name: { type: String, required: true, trim: true },
    party_symbol: { type: String, required: true, trim: true }, // can be URL/path

    // scope
    state: { type: String, required: true, trim: true, lowercase: true },
    constituency_type: { type: String, enum: ["ASSEMBLY", "LOKSABHA"], required: true },

    // exactly one required depending on type
    assembly_constituency_name: { type: String, default: "" },
    loksabha_constituency_name: { type: String, default: "" },

    ward: { type: String, default: "" }, // optional

    createdByRoUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

// ✅ prevent duplicate candidate by email inside same election
CandidateSchema.index({ electionId: 1, candidate_email: 1 }, { unique: true });

// ✅ optional: prevent duplicate candidate_id_number in same election
CandidateSchema.index({ electionId: 1, candidate_id_number: 1 }, { unique: true });

export default mongoose.model("Candidate", CandidateSchema);
//////////////////////////////////////////////////////////////////
CandidateSchema.index(
  { electionId: 1, constituency_type: 1, assembly_constituency_name: 1, loksabha_constituency_name: 1, candidate_id_number: 1 },
  { unique: true }
);