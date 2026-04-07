import mongoose from "mongoose";

const OfficerSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true
    },

    photo: { type: String },
    gender: { type: String },
    date_of_birth: { type: String },
    age: { type: Number },

    personal_code_number: {
      type: String,
      unique: true,
      sparse: true
    },
    state: { type: String},

    block_name: { type: String },
    polling_station: { type: String },

    // ✅ NEW: officer confirm cheytho?
    details_verified: { type: Boolean, default: false }
  },
  { timestamps: true } // ✅ createdAt, updatedAt
);

export default mongoose.models.Officers || mongoose.model("Officers", OfficerSchema);