


import mongoose from "mongoose";

const ReturningOfficereSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },

    // identity / official
    returning_officer_id: { type: String, required: true, trim: true },
    designation: { type: String, required: true, trim: true },
    department: { type: String, default: "", trim: true },

    // personal
    photo: { type: String, default: "" },
    gender: { type: String, required: true, enum: ["male", "female", "other"] },
    date_of_birth: { type: String, required: true }, // YYYY-MM-DD
    age: { type: Number, required: true, min: 18, max: 120 },

    // verification
    details_verified: { type: Boolean, default: false },

    // audit
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

export default mongoose.model("ReturningOfficers", ReturningOfficereSchema);
