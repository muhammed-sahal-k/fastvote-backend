












import mongoose from "mongoose";

const VoterSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true, // one user = one voter details doc
    },

    photo: { type: String, default: "" }, // base64 OR url/path (your choice)
    date_of_birth: { type: String, default: "" },
    gender: { type: String, default: "" },
    age: { type: Number, default: null },
    parent_name: { type: String, default: "" },
    address: { type: String, default: "" },

    state: { type: String, default: "" },
    district: { type: String, default: "" },
    pin_code: { type: Number, default: null },
    ward: { type: String, default: "" },
    assembly_consistency: { type: String, default: "" },
    lokhasabha_consistency: { type: String, default: "" },

    // ✅ unique fields (allow null/empty, but if provided must be unique)
    aadhaar_number: { type: String, unique: true, sparse: true, trim: true },
    epic_number: { type: String, unique: true, sparse: true, trim: true },

    details_verified: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// ✅ explicit indexes (recommended)
VoterSchema.index({ aadhaar_number: 1 }, { unique: true, sparse: true });
VoterSchema.index({ epic_number: 1 }, { unique: true, sparse: true });

export default mongoose.models.Voters || mongoose.model("Voters", VoterSchema);